"use client";

import { serializeCsv } from "@/utils/csv/serialize-csv";
import { Button } from "@workspace/ui/components/button";
import { Download } from "lucide-react";
import * as React from "react";

type DataTableExportButtonProps = {
  filename?: string;
  data: Array<Record<string, unknown>>;
  disabled?: boolean;
};

export function DataTableExportButton({
  filename,
  data,
  disabled = false,
}: DataTableExportButtonProps) {
  const handleExport = React.useCallback(() => {
    try {
      if (data.length === 0) {
        console.warn("No data to export");
        return;
      }

      // Generate filename with timestamp
      const timestamp = new Date().toISOString().split("T")[0];
      const finalFilename =
        filename === undefined || filename === ""
          ? `export-${timestamp}.csv`
          : filename;

      // The byte order mark makes Excel read the file as UTF-8.
      const blob = new Blob(["\uFEFF", serializeCsv(data)], {
        type: "text/csv;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const link = Object.assign(document.createElement("a"), {
        href: url,
        download: finalFilename,
      });
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Error exporting data:", error);
    }
  }, [data, filename]);

  return (
    <Button
      onClick={handleExport}
      disabled={disabled}
      variant="outline"
      size="sm"
      className="gap-2"
    >
      <Download className="size-4" />
      Exporter
    </Button>
  );
}
