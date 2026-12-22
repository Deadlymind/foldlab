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
    "Yes. Print the PDF across several sheets and join them along the guides. Try it with a paper model first.",
} as const;
