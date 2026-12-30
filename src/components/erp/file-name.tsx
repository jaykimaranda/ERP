/** Shown above every download button. The second line goes away with the sample data. */
export function FileName({ name }: { name: string }) {
  return (
    <p className="text-center text-[13px] text-muted-foreground">
      File name
      <span className="block font-medium text-foreground">{name}</span>
      Contains sample data for now.
    </p>
  );
}
