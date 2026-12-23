import { MAX_CATEGORY_NAME } from "@finapp/shared/categories";
import type { Category } from "@finapp/shared/schemas";
import { useEffect, useState, type ReactElement } from "react";
import type { Change } from "./changes.ts";

// FACTORY:BEGIN categories-section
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
  const [name, setName] = useState("");

  useEffect(() => {
    setName("");
  }, [categories.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || name.trim() === "") return;
    onChange("/api/categories/add", { name });
  };

  return (
    <section aria-labelledby="categories-heading">
      <h2 id="categories-heading">Your categories</h2>
      <p className="note">The built-in categories are always available too.</p>
      {categories.length > 0 && (
        <ul className="categories" aria-label="Your categories">
          {categories.map((cat) => (
            <li key={cat}>{cat}</li>
          ))}
        </ul>
      )}
      <form className="add-category" onSubmit={handleSubmit}>
        <label>
          New category{" "}
          <input
            value={name}
            maxLength={MAX_CATEGORY_NAME}
            onChange={(e) => setName(e.target.value)}
            aria-label="New category"
          />
        </label>
        <button
          type="submit"
          aria-disabled={saving ? "true" : undefined}
        >
          Add category
        </button>
      </form>
    </section>
  );
}
// FACTORY:END categories-section
