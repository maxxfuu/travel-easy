/** The start of a place's notes, as shown in the sidebar lists. */
export const PlaceNotes = ({ notes }: { notes: string }) => (
  <span className="mt-0.5 line-clamp-2 text-xs break-words whitespace-pre-line text-foreground/80" title={notes}>
    {notes}
  </span>
)
