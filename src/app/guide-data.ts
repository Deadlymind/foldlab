export const guide = {
  kind: "Packaging design",
  input: "PNG, JPG, WebP",
  output: "PDF, SVG, PNG",
  steps: [
    "Choose the box style and enter the finished dimensions in millimetres.",
    "Apply artwork and rotate the preview to check the front and sides.",
    "Inspect the cut pattern and print at actual size. Verify the scale before cutting.",
  ],
  question: "Can I print large boxes?",
  answer:
    "Yes. Print a tiled PDF, join the sheets along the guides and test a paper prototype first.",
} as const;
