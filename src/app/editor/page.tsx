import { Editor } from "@/editor/editor";
import { metaOf } from "../meta";

export const metadata = metaOf("/editor/", "Editor");
export default function Page() {
  return <Editor />;
}
