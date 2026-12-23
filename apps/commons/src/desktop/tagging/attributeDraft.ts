export const COMMIT_ATTRIBUTE_DRAFT_EVENT = 'desktop-tagging:commit-attribute-draft';

/** Have the Attributes panel write any value still being typed, e.g. before a save. */
export const commitAttributeDraft = () =>
  window.dispatchEvent(new CustomEvent(COMMIT_ATTRIBUTE_DRAFT_EVENT));
