/**
 * Stable `view-transition-name` shared by a folder tile and its dialog so
 * the View Transition morphs one into the other when the folder opens.
 * A short hash of the name keeps distinct folders from colliding (names
 * differing only in punctuation would otherwise slugify identically).
 */
const folderViewTransitionName = (folderName: string): string => {
  let hash = 0;
  for (let index = 0; index < folderName.length; index += 1) {
    hash = (hash * 31 + folderName.charCodeAt(index)) | 0;
  }
  return `folder-${(hash >>> 0).toString(16)}`;
};

export default folderViewTransitionName;
