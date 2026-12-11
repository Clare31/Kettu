/** A backtick-delimited inline code span `[from, to)` inside a single text block. */
export interface TextSpan {
  from: number
  to: number
}

/**
 * Finds CommonMark inline code spans delimited by matching runs of backticks within `text`
 * (without crossing a blank line). Unmatched backtick runs stay ordinary text.
 */
export function inlineCodeSpans(text: string): TextSpan[] {
  const spans: TextSpan[] = []
  let i = 0
  while (i < text.length) {
    if (text[i] !== '`') {
      i++
      continue
    }
    const openStart = i
    while (i < text.length && text[i] === '`') i++
    const ticks = i - openStart
    let j = i
    let matchedEnd = -1
    while (j < text.length) {
      if (
        (text[j] === '\n' && text[j + 1] === '\n') ||
        (text[j] === '\r' && text[j + 1] === '\n' && text[j + 2] === '\r' && text[j + 3] === '\n')
      ) {
        break
      }
      if (text[j] === '`') {
        const closeStart = j
        while (j < text.length && text[j] === '`') j++
        if (j - closeStart === ticks) {
          matchedEnd = j
          break
        }
      } else {
        j++
      }
    }
    if (matchedEnd !== -1) {
      spans.push({ from: openStart, to: matchedEnd })
      i = matchedEnd
    }
  }
  return spans
}
