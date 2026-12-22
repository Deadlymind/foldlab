import type { Step } from "@/box/blank";

/** The moments that show the steps best: the flat blank, each step shortly before it is done, and the finished box last. */
export const moments = (steps: readonly Step[]): number[] => steps.map(({ until }, index) => (index === 0 ? 0 : index === steps.length - 1 ? 1 : steps[index - 1].until + (until - steps[index - 1].until) * 0.72));
