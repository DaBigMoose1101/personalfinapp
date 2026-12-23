target: packages/web/src/CategoriesSection.tsx
markers: categories-section

## Functions
```ts
/**
 * The user's own categories and a form to create one:
 * <section aria-labelledby="categories-heading">
 *   <h2 id="categories-heading">Your categories</h2>
 *   <p className="note">The built-in categories are always available too.</p>
 *   when `categories` is not empty: <ul className="categories" aria-label="Your categories"> with
 *     one <li key={name}>{name}</li> each, in order
 *   <form className="add-category">
 *     <label>New category <input value={name} maxLength={MAX_CATEGORY_NAME} ...></label>
 *     <button type="submit">Add category</button>
 * Submitting (preventDefault) calls onChange("/api/categories/add", { name }) unless `saving` or
 * the name is blank. While `saving` the button has aria-disabled="true" (never disabled). The
 * input keeps its text until the number of categories changes (useEffect on categories.length),
 * so a refused name can be corrected. Names are shown only as React text.
 */
export function CategoriesSection({
  categories,
  saving,
  onChange,
}: {
  categories: Category[];
  saving: boolean;
  onChange: Change;
}): ReactElement {
  throw new Error("not implemented");
}
```

## Context
MAX_CATEGORY_NAME is imported. Change is (path: string, body: unknown) => void, in packages/web/src/changes.ts.

## Tests
describe("the user's own categories") in packages/web/src/changes.test.tsx

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly.
Send the name as typed (the server trims it).
