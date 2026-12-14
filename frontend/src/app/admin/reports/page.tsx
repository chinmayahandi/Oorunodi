"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, FileBarChart2, Loader2 } from "lucide-react";

import {
  AdminGuardShell,
  type AdminSessionContextValue,
} from "@/components/admin/AdminGuardShell";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { downloadAdminReportCsv, fetchAdminReport } from "@/services/dashboard.service";
import type { AdminReportResponse, AdminReportType } from "@/types/api";

const REPORT_OPTIONS: Array<{ value: AdminReportType; label: string; hint: string }> = [
  {
    value: "verification_status",
    label: "Verification Status",
    hint: "Breakdown of businesses by verification & application status",
  },
  {
    value: "tourist_registrations",
    label: "Tourist Registrations",
    hint: "Registered traveler accounts within the selected date window",
  },
  {
    value: "business_registrations",
    label: "Business Registrations",
    hint: "Partner business applications with references and districts",
  },
  {
    value: "services_by_category",
    label: "Services by Category",
    hint: "Published, draft, and unpublished service totals across 8 verticals",
  },
  {
    value: "businesses_by_district",
    label: "Businesses by District",
    hint: "Regional distribution of partner businesses across Karnataka",
  },
  {
    value: "service_publication_status",
    label: "Service Publication Status",
    hint: "All service listings with publication status and created dates",
  },
];

function AdminReportsContent({ accessToken }: AdminSessionContextValue) {
  const { toast } = useToast();
  const [reportType, setReportType] = useState<AdminReportType>("verification_status");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [report, setReport] = useState<AdminReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchAdminReport(accessToken, {
        report_type: reportType,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      });
      setReport(res.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not generate report.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, reportType, startDate, endDate]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      await downloadAdminReportCsv(accessToken, {
        report_type: reportType,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      });
      toast({
        title: "CSV exported",
        description: `Downloaded oorunodi-${reportType}.csv`,
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "CSV export failed.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Platform Reports"
        description="Real database reports across registrations, verification progress, regional coverage, and service catalogs."
        actions={
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={loading || exporting}
            onClick={handleExportCsv}
          >
            {exporting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Download className="size-3.5" />
            )}
            Export CSV
          </Button>
        }
      />

      {errorMsg && <ErrorState title="Report Generation Error" message={errorMsg} />}

      <DashboardPanel contentClassName="p-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="space-y-1 md:col-span-6">
            <Label htmlFor="report-type-select">Report Dataset</Label>
            <select
              id="report-type-select"
              value={reportType}
              onChange={(e) => setReportType(e.target.value as AdminReportType)}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800"
            >
              {REPORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500">
              {REPORT_OPTIONS.find((o) => o.value === reportType)?.hint}
            </p>
          </div>
          <div className="space-y-1 md:col-span-3">
            <Label htmlFor="report-start-date">From Date</Label>
            <Input
              id="report-start-date"
              type="date"
              className="h-9 text-xs"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="space-y-1 md:col-span-3">
            <Label htmlFor="report-end-date">To Date</Label>
            <Input
              id="report-end-date"
              type="date"
              className="h-9 text-xs"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>
      </DashboardPanel>

      <DashboardPanel
        title={report?.title ?? "Report Output"}
        description={
          report
            ? `${report.total_records} row(s) · Generated ${new Date(report.generated_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`
            : "Generating dataset..."
        }
        actions={
          report && Object.keys(report.summary).length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(report.summary).map(([k, v]) => (
                <Badge key={k} variant="forest" className="text-[11px] capitalize">
                  {k.replace(/_/g, " ")}: {String(v)}
                </Badge>
              ))}
            </div>
          ) : undefined
        }
        contentClassName="p-0"
      >
        {loading ? (
          <div className="flex items-center gap-2 p-6 text-xs text-slate-500">
            <Loader2 className="size-4 animate-spin text-[#126B45]" />
            Compiling real database report...
          </div>
        ) : !report || report.rows.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No matching records"
              description="Try widening or clearing the date filters to view records."
              icon={<FileBarChart2 className="size-6" />}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  {report.columns.map((col) => (
                    <th key={col} className="px-4 py-2.5">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    {report.columns.map((col) => (
                      <td key={col} className="px-4 py-2.5 text-slate-700">
                        {String(row[col] ?? "—")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DashboardPanel>
    </div>
  );
}

export default function AdminReportsPage() {
  return (
    <AdminGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Admin Console", href: "/admin" },
        { label: "Reports" },
      ]}
    >
      {(ctx) => <AdminReportsContent {...ctx} />}
    </AdminGuardShell>
  );
}
