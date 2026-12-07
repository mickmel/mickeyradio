import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireRadioOwner } from "./radio-access-middleware";
import { chapterWalkRequest, chapterWalkSave } from "./chapter-walk";
import { chapterWalkBookStart } from "./chapter-walk-book";
export const getChapterWalkBookPositions = createServerFn({ method: "GET" })
  .middleware([requireRadioOwner])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { readChapterWalkBookPositions } = await import("./chapter-walk.server");
    return readChapterWalkBookPositions(context.supabase, context.userId);
  });
export const playChapterWalkBook = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner]).inputValidator(chapterWalkBookStart)
  .handler(async ({ data, context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { startChapterWalkBook } = await import("./chapter-walk.server");
    return startChapterWalkBook(context.supabase, context.userId, data);
  });
export const retrieveChapterWalk = createServerFn({ method: "GET" })
  .middleware([requireRadioOwner]).inputValidator(chapterWalkRequest)
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { readChapterWalk } = await import("./chapter-walk.server");
    return readChapterWalk(data);
  });
export const importChapterWalkRecording = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner]).inputValidator(chapterWalkSave)
  .handler(async ({ data, context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { saveChapterWalkRecording } = await import("./chapter-walk.server");
    return saveChapterWalkRecording(context.supabase, context.userId, data);
  });
