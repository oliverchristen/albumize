# Albumize

## UI

- No layout shift. Text that changes while the page is open (status, progress, numbers, loading states) keeps a fixed
  place and size: reserve the lines it can need (`min-height`), use fixed-width numbers (`tabular-nums`, fixed
  decimals), and render a line from the start with a placeholder instead of adding it later. Lines that only come and
  go (errors, hints) stand below everything that the user clicks.
