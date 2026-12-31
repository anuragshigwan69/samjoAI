/** Lines of a title that come up from behind their own baseline, one after the other. */
export function Rise({ lines }: { lines: string[] }) {
  return lines.map((line, i) => (
    <span key={line} className="rise"><span style={{ animationDelay: `${0.15 + i * 0.12}s` }}>{line}{' '}</span></span>
  ));
}
