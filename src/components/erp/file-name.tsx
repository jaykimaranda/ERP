import { useErp } from "@/lib/store";

/** Shown above every download button. Says so while the made-up records are still there. */
export function FileName({ name }: { name: string }) {
  const { samples } = useErp().data;
  return (
    <p className="text-center text-[13px] text-muted-foreground">
      File name
      <span className="block font-medium text-foreground">{name}</span>
      {samples && "Contains sample data for now."}
    </p>
  );
}
