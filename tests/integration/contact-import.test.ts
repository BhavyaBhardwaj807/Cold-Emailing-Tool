import { beforeEach, describe, expect, it, vi } from "vitest";
import { utils, write } from "xlsx";
import { POST } from "@/app/api/imports/route";
import { MAX_FILE_BYTES, type Mapping } from "@/modules/imports/contract";
import { findExistingEmails, saveImport } from "@/modules/imports/repository";

vi.mock("@/lib/supabase/profile-session", () => ({
  requireProfileUser: async () => "test-owner",
}));
vi.stubEnv("OUTREACH_OWNER_ID", "test-owner");
vi.mock("@/modules/imports/repository", () => ({
  findExistingEmails: vi.fn(),
  saveImport: vi.fn(),
}));

function request(action: string, file: File, mapping?: Mapping) {
  const body = new FormData();
  body.set("action", action);
  body.set("file", file);
  if (mapping) body.set("mapping", JSON.stringify(mapping));
  return POST(
    new Request("http://localhost/api/imports", { method: "POST", body }),
  );
}

function csv(contents: string) {
  return new File([contents], "contacts.csv", { type: "text/csv" });
}

describe("contact import route", () => {
  beforeEach(() => vi.resetAllMocks());

  it("previews up to 15 CSV rows, preserving quoted cells and spreadsheet row numbers", async () => {
    const extra = Array.from(
      { length: 16 },
      () => "Extra,extra@example.com",
    ).join("\r\n");
    const response = await request(
      "preview",
      csv(
        `\uFEFFFounder Name,Work Email\r\n\r\n"Example, Founder\r\nJr.",new@example.com\r\n${extra}`,
      ),
    );
    expect(response.status).toBe(200);
    const preview = await response.json();
    expect(preview).toMatchObject({
      total: 17,
      mapping: { name: 0, email: 1 },
    });
    expect(preview.rows).toHaveLength(15);
    expect(preview.rows[0]).toEqual({
      number: 3,
      cells: ["Example, Founder\r\nJr.", "new@example.com"],
    });
    expect(preview.rows[1].number).toBe(5);
    expect(findExistingEmails).not.toHaveBeenCalled();
  });

  it.each([
    ["xlsx", "xlsx"],
    ["xls", "biff8"],
  ] as const)("reads the first .%s worksheet", async (extension, bookType) => {
    const workbook = utils.book_new();
    utils.book_append_sheet(
      workbook,
      utils.aoa_to_sheet([
        ["Full Name", "Email Address", "LinkedIn profile"],
        [],
        [
          "Excel Contact",
          "work@example.com",
          "https://in.linkedin.com/in/contact",
        ],
      ]),
      "Contacts",
    );
    utils.book_append_sheet(
      workbook,
      utils.aoa_to_sheet([["Ignore this sheet"]]),
      "Other",
    );
    const bytes = new Uint8Array(
      write(workbook, { type: "array", bookType }) as ArrayBuffer,
    );
    const response = await request(
      "preview",
      new File([bytes], `contacts.${extension}`),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      sheetName: "Contacts",
      total: 1,
      rows: [
        {
          number: 3,
          cells: [
            "Excel Contact",
            "work@example.com",
            "https://in.linkedin.com/in/contact",
          ],
        },
      ],
      mapping: { name: 0, email: 1, linkedin: 2 },
    });
  });

  it("validates required fields and LinkedIn, flags duplicates, and persists only mapped database fields", async () => {
    vi.mocked(findExistingEmails).mockResolvedValue(
      new Set(["old@example.com"]),
    );
    vi.mocked(saveImport).mockResolvedValue(1);
    const file = csv(
      [
        "Custom person,Inbox,Employer,Position,Social,Website",
        "Founder,NEW@example.com,Company,CEO,https://linkedin.com/in/founder,https://example.com",
        "Duplicate,new@example.com,,,,",
        "Existing,old@example.com,,,,",
        ",,,,,",
        ",invalid,,,https://linkedin.com.example.com/in/founder,",
        "Missing email",
        "Another new,fresh@example.com,,,,",
      ].join("\n"),
    );
    const mapping = {
      name: 0,
      email: 1,
      company: 2,
      role: 3,
      linkedin: 4,
      website: 5,
    };
    const response = await request("validate", file, mapping);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      total: 6,
      duplicates: 2,
      invalid: 2,
      ready: 2,
      issues: [
        { row: 3, kind: "duplicate" },
        { row: 4, kind: "duplicate" },
        {
          row: 6,
          kind: "invalid",
          messages: [
            "Name is required.",
            "Enter a valid email address.",
            "Enter a valid LinkedIn URL starting with https:// or http://.",
          ],
        },
        { row: 7, kind: "invalid", messages: ["Email is required."] },
      ],
    });
    expect(findExistingEmails).toHaveBeenCalledWith("test-owner", [
      "new@example.com",
      "old@example.com",
      "fresh@example.com",
    ]);
    expect(saveImport).not.toHaveBeenCalled();

    // The database can encounter a new duplicate between review and save.
    const imported = await request("import", file, mapping);
    expect(await imported.json()).toEqual({
      total: 6,
      duplicates: 3,
      invalid: 2,
      imported: 1,
    });
    expect(saveImport).toHaveBeenCalledWith("test-owner", "contacts.csv", 6, [
      {
        name: "Founder",
        email: "new@example.com",
        company: "Company",
        role: "CEO",
        linkedin_url: "https://linkedin.com/in/founder",
      },
      {
        name: "Existing",
        email: "old@example.com",
        company: "",
        role: "",
        linkedin_url: "",
      },
      {
        name: "Another new",
        email: "fresh@example.com",
        company: "",
        role: "",
        linkedin_url: "",
      },
    ]);
  });

  it("rejects missing and overlapping mappings before database access", async () => {
    const file = csv("Name,Email\nContact,person@example.com");
    for (const mapping of [
      { name: 0 },
      { name: 0, email: 0 },
      { name: 0, email: 2 },
    ]) {
      expect((await request("validate", file, mapping)).status).toBe(400);
    }
    expect(findExistingEmails).not.toHaveBeenCalled();
  });

  it("handles malformed, blank, misnamed and oversized uploads", async () => {
    const files = [
      csv('Name,Email\n"Unclosed,person@example.com'),
      csv("Name,Email\n"),
      csv(""),
      new File(["Name,Email\nContact,person@example.com"], "fake.xls"),
      new File(["Name,Email\nContact,person@example.com"], "contacts.txt"),
      new File([new Uint8Array(MAX_FILE_BYTES + 1)], "large.xlsx"),
    ];
    for (const file of files) {
      const response = await request("preview", file);
      expect(response.status).toBe(422);
      expect(await response.json()).toHaveProperty("error");
    }
  });
});
