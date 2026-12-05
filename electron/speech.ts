// Text-to-speech with the voices built into Windows (System.Speech), saved as WAV.
// Works offline. On other systems it falls back to espeak if it is installed.

import { execFile } from 'child_process'

function run(cmd: string, args: string[], env?: NodeJS.ProcessEnv): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { env: { ...process.env, ...env }, windowsHide: true, maxBuffer: 4 << 20 }, (err, stdout, stderr) => {
      if (err) reject(new Error((stderr || err.message).trim()))
      else resolve(stdout)
    })
  })
}

const PS = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command']

export async function listVoices(): Promise<string[]> {
  if (process.platform === 'win32') {
    const out = await run('powershell', [...PS,
      'Add-Type -AssemblyName System.Speech; (New-Object System.Speech.Synthesis.SpeechSynthesizer).GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object { $_.VoiceInfo.Name }'])
    return out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
  }
  try {
    await run('espeak', ['--version'])
    return ['espeak']
  } catch {
    return []
  }
}

/** rate: -10 (slow) … 10 (fast), as Windows counts it. */
export async function speakToFile(text: string, voice: string, rate: number, out: string): Promise<void> {
  if (process.platform === 'win32') {
    // text and paths go through environment variables so nothing needs quoting
    const script = [
      'Add-Type -AssemblyName System.Speech',
      '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer',
      'if ($env:SH_VOICE) { $s.SelectVoice($env:SH_VOICE) }',
      '$s.Rate = [int]$env:SH_RATE',
      '$s.SetOutputToWaveFile($env:SH_OUT)',
      '$s.Speak($env:SH_TEXT)',
      '$s.Dispose()',
    ].join('; ')
    await run('powershell', [...PS, script], { SH_VOICE: voice, SH_RATE: String(Math.round(rate)), SH_OUT: out, SH_TEXT: text })
    return
  }
  await run('espeak', ['-s', String(Math.round(175 + rate * 12)), '-w', out, text])
}
