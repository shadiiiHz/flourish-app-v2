"use client";

import { Plus, Trash2 } from "lucide-react";

export type ServingTableValue = { headers: string[]; rows: string[][] };

const MAX_COLUMNS = 8;
const MAX_ROWS = 40;

const cellClass =
  "w-full min-w-24 rounded-lg border border-cocoa-900/10 px-2 py-1.5 text-sm outline-none focus:border-sand-400";

/** Free-form table editor: the admin decides every header, row and column. */
export default function ServingTableEditor({
  value,
  onChange,
}: {
  value: ServingTableValue;
  onChange: (next: ServingTableValue) => void;
}) {
  const { headers, rows } = value;

  const setHeader = (c: number, text: string) =>
    onChange({ headers: headers.map((h, i) => (i === c ? text : h)), rows });
  const setCell = (r: number, c: number, text: string) =>
    onChange({
      headers,
      rows: rows.map((row, i) => (i === r ? row.map((x, j) => (j === c ? text : x)) : row)),
    });
  const addColumn = () =>
    onChange({ headers: [...headers, ""], rows: rows.map((r) => [...r, ""]) });
  const removeColumn = (c: number) =>
    onChange({
      headers: headers.filter((_, i) => i !== c),
      rows: rows.map((r) => r.filter((_, i) => i !== c)),
    });
  const addRow = () => onChange({ headers, rows: [...rows, headers.map(() => "")] });
  const removeRow = (r: number) => onChange({ headers, rows: rows.filter((_, i) => i !== r) });

  const iconBtn = "rounded-full p-1.5 text-danger-500 hover:bg-danger-500/10 disabled:opacity-30";

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-cocoa-900/10 p-3">
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1">
          <thead>
            <tr>
              {headers.map((h, c) => (
                <th key={c}>
                  <div className="flex items-center gap-1">
                    <input
                      value={h}
                      onChange={(e) => setHeader(c, e.target.value)}
                      placeholder={`ستون ${c + 1}`}
                      className={`${cellClass} bg-sand-100 font-bold`}
                    />
                    <button
                      type="button"
                      onClick={() => removeColumn(c)}
                      disabled={headers.length <= 1}
                      aria-label="حذف ستون"
                      className={iconBtn}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => (
                  <td key={c}>
                    <input
                      value={cell}
                      onChange={(e) => setCell(r, c, e.target.value)}
                      className={cellClass}
                    />
                  </td>
                ))}
                <td>
                  <button
                    type="button"
                    onClick={() => removeRow(r)}
                    disabled={rows.length <= 1}
                    aria-label="حذف سطر"
                    className={iconBtn}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={addRow}
          disabled={rows.length >= MAX_ROWS}
          className="flex items-center gap-1 rounded-full bg-sand-100 px-3 py-1.5 text-xs font-bold text-cocoa-900 disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" /> سطر
        </button>
        <button
          type="button"
          onClick={addColumn}
          disabled={headers.length >= MAX_COLUMNS}
          className="flex items-center gap-1 rounded-full bg-sand-100 px-3 py-1.5 text-xs font-bold text-cocoa-900 disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" /> ستون
        </button>
      </div>
    </div>
  );
}
