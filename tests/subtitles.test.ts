import { describe, expect, it } from 'vitest'
import { formatSrt, parseSrt, splitIntoSubtitles } from '../src/engine/subtitles'
import { addSubtitle } from '../src/state/edit'
import { newProject } from '../src/state/project'

const SRT = `﻿1
00:00:01,000 --> 00:00:03,500
Hello <i>there</i>

2
00:00:04,250 --> 00:00:06,000
Two lines
of text
`

describe('srt', () => {
  it('parses times, strips tags and keeps line breaks', () => {
    const s = parseSrt(SRT.replace(/\n/g, '\r\n'))
    expect(s.map(({ start, end, text }) => ({ start, end, text }))).toEqual([
      { start: 1, end: 3.5, text: 'Hello there' },
      { start: 4.25, end: 6, text: 'Two lines\nof text' },
    ])
  })

  it('round-trips', () => {
    const s = parseSrt(SRT)
    expect(parseSrt(formatSrt(s)).map((x) => x.text)).toEqual(s.map((x) => x.text))
    expect(formatSrt(s)).toContain('00:00:04,250 --> 00:00:06,000')
  })
})

describe('splitting a script', () => {
  it('covers the whole duration in order, one sentence at a time', () => {
    const s = splitIntoSubtitles('First thing. Second thing! And a third?', 2, 6)
    expect(s.map((x) => x.text)).toEqual(['First thing.', 'Second thing!', 'And a third?'])
    expect(s[0].start).toBe(2)
    expect(s[2].end).toBeCloseTo(8)
    expect(s[1].start).toBeCloseTo(s[0].end)
  })
})

describe('adding subtitles', () => {
  it('stops before the next one', () => {
    const [p1] = addSubtitle(newProject(), 2)
    const [p2, id] = addSubtitle(p1, 0.5)
    expect(p2.subtitles.find((s) => s.id === id)!.end).toBe(2)
  })
})
