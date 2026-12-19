type CharsProps = { text: string };

export function Chars({ text }: CharsProps) {
  return (
    <>
      {Array.from(text).map((char, i) => (
        <span
          key={i}
          data-char=""
          style={{ display: "inline-block", whiteSpace: "pre" }}
        >
          {char}
        </span>
      ))}
    </>
  );
}
