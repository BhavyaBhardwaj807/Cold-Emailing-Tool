import type { ReactNode } from "react";
import {
  LONG_PROFILE_TEXT,
  MAX_PROFILE_ENTRIES,
  SHORT_PROFILE_TEXT,
  type Profile,
} from "@/modules/profile/schema";

const inputClass =
  "w-full rounded-lg border border-border bg-white px-3 py-2 text-sm focus:border-primary focus:outline-2 focus:outline-primary";

export const primaryButton =
  "rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-teal-900 disabled:opacity-50";
export const secondaryButton =
  "rounded-lg border border-border bg-white px-3 py-2 text-sm font-semibold text-primary hover:bg-teal-50 disabled:opacity-50";

export function TextField({
  label,
  value,
  onChange,
  multiline = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-medium">
      {label}
      {multiline ? (
        <textarea
          className={inputClass}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          maxLength={LONG_PROFILE_TEXT}
          rows={3}
        />
      ) : (
        <input
          className={inputClass}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          maxLength={SHORT_PROFILE_TEXT}
        />
      )}
    </label>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 rounded-2xl border border-border bg-white p-5 sm:p-6">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function Entries<T>({
  label,
  empty,
  items,
  onChange,
  render,
}: {
  label: string;
  empty: T;
  items: T[];
  onChange: (items: T[]) => void;
  render: (item: T, onEdit: (value: T) => void, index: number) => ReactNode;
}) {
  return (
    <div className="grid gap-3">
      {items.length === 0 && (
        <p className="text-sm text-muted-foreground">No entries yet.</p>
      )}
      {items.map((item, index) => (
        <fieldset
          key={index}
          className="grid gap-3 rounded-xl border border-border bg-background p-3 sm:p-4"
        >
          <legend className="px-1 text-xs font-medium text-muted-foreground">
            {label} {index + 1}
          </legend>
          {render(
            item,
            (value) =>
              onChange(items.map((entry, i) => (i === index ? value : entry))),
            index,
          )}
          <button
            className="justify-self-end rounded px-2 py-1 text-sm font-medium text-red-700 hover:bg-red-50"
            type="button"
            aria-label={`Remove ${label.toLowerCase()} ${index + 1}`}
            onClick={() => onChange(items.filter((_, i) => i !== index))}
          >
            Remove
          </button>
        </fieldset>
      ))}
      <button
        className={`${secondaryButton} justify-self-start`}
        type="button"
        onClick={() => onChange([...items, empty])}
        disabled={items.length >= MAX_PROFILE_ENTRIES}
      >
        Add {label.toLowerCase()}
      </button>
    </div>
  );
}

function TextEntries({
  label,
  items,
  onChange,
}: {
  label: string;
  items: string[];
  onChange: (items: string[]) => void;
}) {
  return (
    <Entries
      label={label}
      items={items}
      onChange={onChange}
      empty=""
      render={(item, edit) => (
        <TextField label={label} value={item} onChange={edit} />
      )}
    />
  );
}

const educationFields = {
  institution: "Institution",
  degree: "Degree",
  field: "Field of study",
  startYear: "Start year",
  endYear: "End year",
};
const experienceFields = {
  company: "Company",
  role: "Role",
  startDate: "Start date",
  endDate: "End date",
  description: "Description",
};
const projectFields = { name: "Project name", description: "Description" };

function EntryFields<T extends Record<string, string>>({
  fields,
  item,
  onChange,
}: {
  fields: T;
  item: Record<keyof T, string>;
  onChange: (item: Record<keyof T, string>) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {(Object.keys(fields) as (keyof T)[]).map((key) => (
        <div
          key={String(key)}
          className={key === "description" ? "sm:col-span-2" : undefined}
        >
          <TextField
            label={fields[key]}
            value={item[key]}
            multiline={key === "description"}
            onChange={(value) => onChange({ ...item, [key]: value })}
          />
        </div>
      ))}
    </div>
  );
}

const listSections = [
  ["skills", "Skills", "Skill"],
  ["achievements", "Achievements", "Achievement"],
  ["interests", "Interests", "Interest"],
  ["careerGoals", "Career goals", "Career goal"],
] as const;

export function ProfileEditor({
  profile,
  onChange,
}: {
  profile: Profile;
  onChange: (profile: Profile) => void;
}) {
  function update<K extends keyof Profile>(key: K, value: Profile[K]) {
    onChange({ ...profile, [key]: value });
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="grid gap-4">
        <Section title="Personal details">
          <TextField
            label="Full name"
            value={profile.fullName}
            onChange={(value) => update("fullName", value)}
          />
          <TextField
            label="Headline"
            value={profile.headline}
            onChange={(value) => update("headline", value)}
          />
        </Section>
        <Section title="Experience">
          <Entries
            label="Experience"
            items={profile.experience}
            empty={{
              company: "",
              role: "",
              startDate: "",
              endDate: "",
              description: "",
            }}
            onChange={(items) => update("experience", items)}
            render={(item, edit) => (
              <EntryFields
                fields={experienceFields}
                item={item}
                onChange={edit}
              />
            )}
          />
        </Section>
        <Section title="Education">
          <Entries
            label="Education"
            items={profile.education}
            empty={{
              institution: "",
              degree: "",
              field: "",
              startYear: "",
              endYear: "",
            }}
            onChange={(items) => update("education", items)}
            render={(item, edit) => (
              <EntryFields
                fields={educationFields}
                item={item}
                onChange={edit}
              />
            )}
          />
        </Section>
        <Section title="Projects">
          <Entries
            label="Project"
            items={profile.projects}
            empty={{ name: "", description: "", technologies: [] }}
            onChange={(items) => update("projects", items)}
            render={(item, edit) => (
              <>
                <EntryFields
                  fields={projectFields}
                  item={item}
                  onChange={(fields) => edit({ ...item, ...fields })}
                />
                <TextEntries
                  label="Technology"
                  items={item.technologies}
                  onChange={(technologies) => edit({ ...item, technologies })}
                />
              </>
            )}
          />
        </Section>
      </div>
      <div className="grid gap-4">
        {listSections.map(([key, title, label]) => (
          <Section key={key} title={title}>
            <TextEntries
              label={label}
              items={profile[key]}
              onChange={(items) => update(key, items)}
            />
          </Section>
        ))}
      </div>
    </div>
  );
}
