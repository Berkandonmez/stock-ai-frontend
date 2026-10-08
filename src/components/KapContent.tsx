import { useThemedStyles } from "../theme/appearance";
import { useMemo, useState } from "react";
import { Link } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { DisclosureDetail, KapContentBlock, KapTableCell } from "../api/client";

export function splitKapSections(detail: DisclosureDetail) {
  const explanation: KapContentBlock[] = [];
  const content: KapContentBlock[] = [];
  let inExplanation = false;
  const blocks = detail.structured_content_version === 1 ? detail.content_blocks ?? [] : [];
  for (const block of blocks) {
    const label = block.type === "heading" ? block.text : block.type === "field" ? block.label : "";
    const isExplanation = /^(açıklama|açıklamalar|bildirim açıklaması|bildirim açıklamaları)\s*:?$/u
      .test(label.trim().toLocaleLowerCase("tr-TR"));
    if (block.type === "heading") inExplanation = isExplanation;
    if (isExplanation && block.type === "heading") continue;
    if (isExplanation && block.type === "field") {
      explanation.push({ type: "paragraph", text: block.value });
    } else {
      (inExplanation ? explanation : content).push(block);
    }
  }
  return { explanation, content };
}

// Repeat row-spanning labels on each row so no data column moves to the left.
export function layoutKapTable(rows: KapTableCell[][]): (KapTableCell | null)[][] | null {
  const grid: (KapTableCell | null)[][] = rows.map(() => []);
  for (let r = 0; r < rows.length; r++) {
    let column = 0;
    for (const cell of rows[r]) {
      if (![cell.colspan, cell.rowspan].every(span => Number.isInteger(span) && span > 0 && span <= 100)) return null;
      while (grid[r][column]) column++;
      if (column + cell.colspan > 100) return null;
      for (let y = r; y < Math.min(rows.length, r + cell.rowspan); y++) {
        for (let x = column; x < column + cell.colspan; x++) {
          if (grid[y][x]) return null;
          grid[y][x] = cell;
        }
      }
      column += cell.colspan;
    }
  }
  const width = Math.max(0, ...grid.map(row => row.length));
  return grid.map(row => Array.from({ length: width }, (_, i) => row[i] ?? null));
}

export function tableToInformation(rows: KapTableCell[][]) {
  const grid = layoutKapTable(rows);
  const headers: string[] = [];
  return (grid ?? rows).flatMap(row => {
    // A merged cell occurs once per row, but keeps its original column position.
    const cells = row.flatMap((cell, column) => cell && (column === 0 || row[column - 1] !== cell)
      ? [{ cell, column }] : []);
    const populated = cells.filter(({ cell }) => cell.text.trim());
    if (!populated.length) return [];
    if (populated.every(({ cell }) => cell.is_header)) {
      row.forEach((cell, column) => { if (cell?.is_header) headers[column] = cell.text; });
      return [{ label: populated.map(({ cell }) => cell.text).join(" · "), value: "" }];
    }
    const first = populated[0];
    const values = cells.filter(({ column }) => column > first.column)
      .filter(({ cell, column }) => cell.text.trim() || headers[column]);
    return [{
      label: first.cell.text,
      value: values.map(({ cell, column }) =>
        `${grid && headers[column] ? `${headers[column]}: ` : ""}${cell.text || "—"}`
      ).join("\n"),
    }];
  });
}

function KapTableText({ rows }: { rows: KapTableCell[][] }) {
  const styles = useThemedStyles(baseStyles);
  const [expanded, setExpanded] = useState(false);
  const entries = useMemo(() => tableToInformation(rows), [rows]);
  return <View>
    {(expanded ? entries : entries.slice(0, 10)).map((entry, i) =>
      <Text key={i} selectable style={styles.paragraph}>
        {entry.value ? `${entry.label}\n${entry.value}` : entry.label}
      </Text>)}
    {entries.length > 10 && <Pressable accessibilityRole="button" onPress={() => setExpanded(value => !value)} style={styles.toggle}>
      <Text style={styles.link}>{expanded ? "Bilgileri daralt" : `Tüm bilgileri göster (${entries.length})`}</Text>
    </Pressable>}
  </View>;
}

export default function KapContent({ detail, section = "content" }: {
  detail: DisclosureDetail; section?: "content" | "explanation";
}) {
  const styles = useThemedStyles(baseStyles);
  const [showOriginal, setShowOriginal] = useState(false);
  const blocks = splitKapSections(detail)[section];
  const structured = detail.structured_content_version === 1 && !!detail.content_blocks?.length;
  const attachments = (detail.attachments ?? []).filter(item =>
    /^https:\/\/www\.kap\.org\.tr\/tr\/api\/file\/download\/[0-9a-f]+$/i.test(item.url));
  return <View>
    {structured ? blocks.map((block, i) => {
      switch (block.type) {
        case "heading": return <Text key={i} selectable style={section === "explanation" ? styles.paragraph : styles.heading}>{block.text}</Text>;
        case "paragraph": return <Text key={i} selectable style={styles.paragraph}>{block.text}</Text>;
        case "field": return section === "explanation"
          ? <Text key={i} selectable style={styles.paragraph}>{`${block.label}\n${block.value}`}</Text>
          : <View key={i} style={styles.field}>
          <Text selectable style={styles.label}>{block.label}</Text>
          <Text selectable style={styles.value}>{block.value}</Text>
        </View>;
        case "table": return <KapTableText key={i} rows={block.rows} />;
        default: return null;
      }
    }) : <Text selectable style={styles.paragraph}>{detail.content}</Text>}
    {section === "content" && attachments.length > 0 && <View style={styles.attachments}>
      <Text style={styles.heading}>Ek dosyalar</Text>
      {attachments.map(item => <Link key={item.url} href={item.url as `https://${string}`} target="_blank" style={styles.attachment}>{item.title} ↗</Link>)}
    </View>}
    {section === "content" && structured && <View>
      <Pressable accessibilityRole="button" onPress={() => setShowOriginal(value => !value)} style={styles.toggle}>
        <Text style={styles.link}>{showOriginal ? "Düz metni gizle" : "Düz metni de göster"}</Text>
      </Pressable>
      {showOriginal && <Text selectable style={styles.paragraph}>{detail.content}</Text>}
    </View>}
  </View>;
}

const baseStyles = StyleSheet.create({
  heading: { color: "#0F172A", fontSize: 18, fontWeight: "700", lineHeight: 26, marginTop: 12, marginBottom: 12 },
  paragraph: { color: "#334155", fontSize: 15, fontWeight: "400", lineHeight: 26, marginBottom: 16 },
  field: { backgroundColor: "#F8FAFC", borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: "#E2E8F0" },
  label: { color: "#64748B", fontSize: 12, lineHeight: 19, marginBottom: 6 },
  value: { color: "#0F172A", fontSize: 15, lineHeight: 24, fontWeight: "500" },
  toggle: { paddingVertical: 14 },
  link: { color: "#2563EB", fontWeight: "600", fontSize: 14 },
  attachments: { marginTop: 12 },
  attachment: { color: "#2563EB", backgroundColor: "#EFF6FF", borderRadius: 8, padding: 12, marginBottom: 8, fontSize: 14, lineHeight: 22 },
});
