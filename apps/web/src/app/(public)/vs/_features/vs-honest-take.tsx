import { SectionBody } from "../../features/_components/section-body";

type VsHonestTakeProps = {
  lead: string;
  points: string[];
};

export function VsHonestTake({ lead, points }: VsHonestTakeProps) {
  return (
    <div className="overflow-hidden rounded-2xl border bg-background">
      <SectionBody className="p-6 md:p-8">
        <p className="text-foreground">{lead}</p>
        <ul className="flex flex-col gap-4">
          {points.map((point) => (
            <li key={point} className="flex gap-3">
              <span
                aria-hidden
                className="mt-[0.7em] size-1.5 shrink-0 rounded-full bg-muted-foreground/60"
              />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </SectionBody>
    </div>
  );
}
