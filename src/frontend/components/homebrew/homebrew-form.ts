/** The fields whose value differs between two versions of a form's draft. */
export function changedFields<Draft extends object>(before: Draft, after: Draft) {
  return (Object.keys(before) as (keyof Draft)[]).filter(
    (key) => comparable(before[key]) !== comparable(after[key]),
  );
}

/** A list (properties, classes) is the same in any order. */
const comparable = (value: unknown) =>
  JSON.stringify(Array.isArray(value) ? [...value].sort() : value);
