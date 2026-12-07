import Link from "next/link";
import { requireProfileUser } from "@/lib/supabase/profile-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ProfileError } from "@/modules/profile/http";

export function DatabaseTabs({ personal }: { personal: boolean }) {
  return (
    <div className="flex flex-wrap gap-3 items-center border-b pb-4">
      {[
        ["Startups", "Startup directory"],
        ["Personal", "My Personal Database"],
      ].map(([view, title]) => {
        const current = personal === (view === "Personal");
        return (
          <Link
            key={view}
            href={"/dashboard?view=" + view}
            aria-current={current ? "page" : undefined}
            className={current ? "btn" : "link px-3"}
          >
            {title}
          </Link>
        );
      })}
    </div>
  );
}

export async function PersonalDatabase({
  query,
}: {
  query: Record<string, string>;
}) {
  const search = String(query.search || "")
    .trim()
    .slice(0, 150);
  const field = ["name", "email", "company", "role"].includes(query.field)
    ? query.field
    : "name";
  const page = Math.max(
    1,
    Math.min(100000, Math.floor(Number(query.page) || 1)),
  );
  const offset = (page - 1) * 50;
  function href(n: number) {
    return (
      "/dashboard?" +
      new URLSearchParams({ view: "Personal", field, search, page: String(n) })
    );
  }
  async function loadContacts() {
    const user = await requireProfileUser();
    const request = createSupabaseServerClient()
      .from("contacts")
      .select("id,name,email,company,role", { count: "exact" })
      .eq("user_id", user)
      .order("name")
      .order("id")
      .range(offset, offset + 49);
    if (search) request.ilike(field, "%" + search + "%");
    return request.throwOnError();
  }
  let result;
  try {
    result = await loadContacts();
  } catch (error) {
    return (
      <main className="panel m-6">
        {error instanceof ProfileError && error.status === 401 ? (
          <Link className="btn" href="/account">
            Sign in to see your contacts
          </Link>
        ) : (
          <p>Couldn’t load your contacts. Refresh to retry.</p>
        )}
      </main>
    );
  }
  const { data, count } = result;
  return (
    <main className="mx-auto grid max-w-6xl gap-5 px-4 py-8 sm:px-8">
      <h1>Startup database</h1>
      <DatabaseTabs personal />
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p>{count} contacts · Only visible to you</p>
        <Link className="link" href="/dashboard/import">
          Import more contacts →
        </Link>
      </div>
      <form className="flex flex-wrap gap-3">
        <input type="hidden" name="view" value="Personal" />
        <select
          className="border rounded-lg p-3"
          name="field"
          aria-label="Search by"
          defaultValue={field}
        >
          <option value="name">Name</option>
          <option value="email">Email</option>
          <option value="company">Company</option>
          <option value="role">Role</option>
        </select>
        <input
          className="grow border rounded-lg p-3"
          name="search"
          defaultValue={search}
          placeholder="Search your contacts"
          aria-label="Search your contacts"
        />
        <button className="btn">Search</button>
        <Link className="link self-center" href="/dashboard?view=Personal">
          Reset
        </Link>
      </form>
      {data.length ? (
        <div className="min-w-0 overflow-x-auto bg-white rounded-xl border">
          <table className="w-full">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Company</th>
                <th>Role</th>
              </tr>
            </thead>
            <tbody>
              {data.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link
                      prefetch={false}
                      className="link"
                      href={"/dashboard?view=Personal&id=" + c.id}
                    >
                      {c.name}
                    </Link>
                  </td>
                  <td>{c.email}</td>
                  <td>{c.company || "—"}</td>
                  <td>{c.role || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="panel">
          {search
            ? "No matches for this search."
            : "Import a spreadsheet to add contacts here."}
        </p>
      )}
      <div className="flex justify-between">
        {page > 1 && (
          <Link className="link" href={href(page - 1)}>
            ← Previous
          </Link>
        )}
        {(count ?? 0) > offset + 50 && (
          <Link className="link ml-auto" href={href(page + 1)}>
            Next →
          </Link>
        )}
      </div>
    </main>
  );
}
