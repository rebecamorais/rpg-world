interface Answer {
  content: unknown;
  loading?: boolean;
  failed?: boolean;
}

/**
 * The `useClassResources` module for a `vi.mock`: the test says what one class answers, and the
 * hook that loads several classes answers the same for each.
 */
export const classHooks = (one: (edition: never, classId: string | null) => Answer) => ({
  useClassResources: one,
  useClassContents: (edition: never, classIds: (string | null)[]) => {
    const all = classIds.map((classId) => one(edition, classId));
    return {
      contents: all.map(({ content }) => content),
      loading: all.some(({ loading }) => loading === true),
      failed: all.some(({ failed }) => failed === true),
    };
  },
});
