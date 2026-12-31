"use client";

import { useRef, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import {
  AlertTriangle,
  Eye,
  FileArchive,
  FolderOpen,
  Loader2,
  MoreHorizontal,
  Pencil,
  Rocket,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

import { KolConfirmDialog as ConfirmDialog } from "@/components/kols/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyableValue } from "@/components/ui/copy-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { VersionDialog } from "@/components/investor-room/version-dialog";
import {
  useCreateInvestorRoomVersion,
  useDeleteInvestorRoomVersion,
  useInvestorRoomVersions,
  usePublishInvestorRoomVersion,
} from "@/hooks/use-investor-room";
import { usePreviewOpener } from "@/hooks/use-investor-room-preview";
import { describeApiError } from "@/lib/api";
import {
  ENDPOINT_STATUS_LABEL,
  VERSION_STATUS_LABEL,
  VERSION_STATUS_VARIANT,
  formatBytes,
  prepareUpload,
  type PreparedUpload,
} from "@/lib/investor-room";
import { readFolder, readZip, type ReadFiles } from "@/lib/investor-room-files";
import { uploadInvestorRoomFile } from "@/lib/investor-room-api";
import { formatDateTime } from "@/lib/utils";
import type {
  InvestorRoomOverview,
  InvestorRoomUploadedFile,
  InvestorRoomVersion,
} from "@/types/investor-room";

/** Files go up a few at a time, so a 20-slide deck takes seconds, not minutes. */
const UPLOAD_CONCURRENCY = 3;

type Confirming = { kind: "publish" | "delete"; version: InvestorRoomVersion } | null;

/**
 * The page investors see: the live version, uploading a new one (the zip it
 * is shared as, or its folder), and every earlier version. A new upload is a
 * draft: review what was found, preview it, then publish.
 */
export function ContentTab({ overview }: { overview: InvestorRoomOverview }) {
  const { data: versions, isLoading, isError, refetch } = useInvestorRoomVersions();
  const publish = usePublishInvestorRoomVersion();
  const remove = useDeleteInvestorRoomVersion();
  const create = useCreateInvestorRoomVersion();
  const { openPreview, previewing } = usePreviewOpener();
  const [picked, setPicked] = useState<{ source: string; prepared: PreparedUpload } | null>(null);
  const [label, setLabel] = useState("");
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<Confirming>(null);
  const zipInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);

  const active = overview.activeVersion;
  const reviewed = versions?.find((version) => version.id === reviewing) ?? null;
  const uploading = !!progress || create.isPending;

  const pick = async (source: string, read: () => Promise<ReadFiles>) => {
    setReading(true);
    try {
      const { files, skipped } = await read();
      setPicked({ source, prepared: prepareUpload(files, overview.limits, skipped) });
      setLabel(source.replace(/\.zip$/i, ""));
    } catch {
      toast.error("That file couldn't be read as a zip.");
    } finally {
      setReading(false);
      if (zipInput.current) zipInput.current.value = "";
      if (folderInput.current) folderInput.current.value = "";
    }
  };

  const upload = async () => {
    // A new selection is still being read: the one on screen is about to be replaced.
    if (!picked || picked.prepared.problem || reading || inFlight.current) return;
    inFlight.current = true;
    const queue = [...picked.prepared.files];
    const uploaded: InvestorRoomUploadedFile[] = [];
    let failed: string | null = null;
    setProgress({ done: 0, total: queue.length });
    const worker = async () => {
      for (let file = queue.shift(); file && !failed; file = queue.shift()) {
        try {
          uploaded.push(await uploadInvestorRoomFile(file.uploadPath, await file.read()));
          setProgress((current) => (current ? { ...current, done: current.done + 1 } : current));
        } catch (error) {
          failed = `${file.uploadPath}: ${describeApiError(error)}`;
        }
      }
    };
    await Promise.all(Array.from({ length: UPLOAD_CONCURRENCY }, worker));
    setProgress(null);
    if (failed) {
      inFlight.current = false;
      toast.error(`Upload stopped. ${failed}`);
      return;
    }
    create.mutate(
      { label: label.trim() || undefined, files: uploaded },
      {
        onSuccess: (version) => {
          toast.success(`Uploaded as version ${version.number}. Review it, preview it, then publish.`);
          setPicked(null);
          setReviewing(version.id);
        },
        onSettled: () => {
          inFlight.current = false;
        },
      },
    );
  };

  const runConfirm = () => {
    if (!confirming || inFlight.current) return;
    inFlight.current = true;
    const { version } = confirming;
    const settle = {
      onSettled: () => {
        inFlight.current = false;
        setConfirming(null);
      },
    };
    if (confirming.kind === "publish") {
      publish.mutate(version.id, {
        onSuccess: () => {
          toast.success(`Version ${version.number} is live`);
          setReviewing(null);
        },
        ...settle,
      });
    } else {
      remove.mutate(version.id, {
        onSuccess: () => toast.success(`Draft ${version.number} deleted`),
        ...settle,
      });
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="space-y-1">
            <CardTitle className="text-base">Live page</CardTitle>
            <CardDescription>What investors see when they open their link.</CardDescription>
          </div>
          <CardAction>
            <Button
              variant="outline"
              onClick={() => openPreview(active?.id)}
              disabled={!active || previewing}
              className="cursor-pointer"
            >
              {previewing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
              Preview
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {active ? (
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <dt className="text-muted-foreground text-xs">Version</dt>
                <dd className="font-medium">
                  v{active.number} · {active.label}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">Slides</dt>
                <dd className="font-medium">{active.slideCount}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">Published</dt>
                <dd className="font-medium">
                  {active.publishedAt ? formatDateTime(active.publishedAt) : "—"}
                  {active.publishedBy && (
                    <span className="text-muted-foreground block text-xs">
                      by {active.publishedBy.name ?? active.publishedBy.email}
                    </span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">Events</dt>
                <dd className="font-medium">{ENDPOINT_STATUS_LABEL[active.endpoint.status]}</dd>
              </div>
            </dl>
          ) : (
            <p className="text-muted-foreground">Nothing is published yet: upload the page below.</p>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <p className="text-muted-foreground text-xs">Room address</p>
              <CopyableValue value={overview.roomUrl} label="Room address" />
            </div>
            <div>
              <p className="text-muted-foreground text-xs">
                Where the page posts its events (ROOM.endpoint; relative, so each visit posts to its own address)
              </p>
              <CopyableValue value={overview.endpointUrl} label="Events address" />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="space-y-1">
            <CardTitle className="text-base">Upload a new version</CardTitle>
            <CardDescription>
              The zip as it is shared, or the folder it unzips to, with index.html at the top. An empty
              ROOM.endpoint is pointed at the room for you. Up to {overview.limits.maxFiles} files,{" "}
              {formatBytes(overview.limits.maxFileBytes)} each.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <input
              ref={zipInput}
              type="file"
              accept=".zip,application/zip"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void pick(file.name, () => readZip(file, overview.limits));
              }}
            />
            <input
              ref={(element) => {
                folderInput.current = element;
                element?.setAttribute("webkitdirectory", "");
              }}
              type="file"
              multiple
              className="hidden"
              onChange={(event) => {
                const files = event.target.files;
                if (!files?.length) return;
                const folder =
                  (files[0] as File & { webkitRelativePath?: string }).webkitRelativePath?.split("/")[0] ||
                  "folder";
                const list = Array.from(files);
                void pick(folder, () => Promise.resolve(readFolder(list)));
              }}
            />
            <Button
              variant="outline"
              onClick={() => zipInput.current?.click()}
              disabled={reading || uploading}
              className="cursor-pointer"
            >
              <FileArchive className="h-4 w-4" />
              Choose zip
            </Button>
            <Button
              variant="outline"
              onClick={() => folderInput.current?.click()}
              disabled={reading || uploading}
              className="cursor-pointer"
            >
              <FolderOpen className="h-4 w-4" />
              Choose folder
            </Button>
            {reading && <Loader2 className="h-5 w-5 animate-spin self-center text-indigo-600" />}
          </div>

          {picked && (
            <div className="space-y-3 rounded-md border border-gray-200 p-4">
              <p className="text-sm text-gray-700">
                <span className="font-medium">{picked.source}</span>:{" "}
                {picked.prepared.files.length} files, {formatBytes(picked.prepared.totalBytes)}
              </p>
              {picked.prepared.problem && (
                <p className="flex items-center gap-2 text-sm text-red-600">
                  <AlertTriangle className="h-4 w-4" />
                  {picked.prepared.problem}
                </p>
              )}
              {picked.prepared.skipped.length > 0 && (
                <details className="text-sm text-gray-600">
                  <summary className="cursor-pointer">
                    {picked.prepared.skipped.length} file{picked.prepared.skipped.length === 1 ? "" : "s"} left
                    out
                  </summary>
                  <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5 text-xs">
                    {picked.prepared.skipped.map((file) => (
                      <li key={file.path}>
                        {file.path} — {file.reason}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <details className="text-sm text-gray-600">
                <summary className="cursor-pointer">Files to upload</summary>
                <ul className="mt-1 max-h-48 overflow-y-auto font-mono text-xs">
                  {picked.prepared.files.map((file) => (
                    <li key={file.uploadPath} className="flex justify-between gap-4">
                      <span className="truncate">{file.uploadPath}</span>
                      <span className="text-gray-400">{formatBytes(file.size)}</span>
                    </li>
                  ))}
                </ul>
              </details>
              <div className="max-w-sm space-y-2">
                <Label htmlFor="ir-version-label">Name this version</Label>
                <Input
                  id="ir-version-label"
                  value={label}
                  maxLength={80}
                  onChange={(event) => setLabel(event.target.value)}
                  placeholder="e.g. Seed deck, 2 Dec"
                  disabled={uploading}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  onClick={() => void upload()}
                  disabled={!!picked.prepared.problem || uploading || reading}
                  className="cursor-pointer"
                >
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  {progress
                    ? `Uploading ${progress.done}/${progress.total}`
                    : create.isPending
                      ? "Checking the page"
                      : "Upload as a draft"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setPicked(null)}
                  disabled={uploading}
                  className="cursor-pointer"
                >
                  Cancel
                </Button>
                <span className="text-muted-foreground text-xs">
                  Investors keep seeing the live page until you publish.
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="space-y-1">
            <CardTitle className="text-base">Versions</CardTitle>
            <CardDescription>
              Every upload, kept. Publishing an earlier one puts it back for investors.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
            </div>
          ) : isError && !versions ? (
            <div className="flex flex-col items-center gap-2 py-6 text-sm">
              <p className="text-red-600">The versions couldn&apos;t be loaded.</p>
              <Button variant="outline" size="sm" onClick={() => void refetch()} className="cursor-pointer">
                Retry
              </Button>
            </div>
          ) : !versions?.length ? (
            <p className="text-muted-foreground py-6 text-center text-sm">No uploads yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Version</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Slides</TableHead>
                  <TableHead>Files</TableHead>
                  <TableHead>Events</TableHead>
                  <TableHead>Uploaded</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {versions.map((version) => (
                  <TableRow key={version.id}>
                    <TableCell>
                      <p className="font-medium text-gray-900">v{version.number}</p>
                      <p className="text-muted-foreground text-xs">{version.label}</p>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant={VERSION_STATUS_VARIANT[version.status]}>
                          {VERSION_STATUS_LABEL[version.status]}
                        </Badge>
                        {version.warnings.length > 0 && (
                          <Badge variant="warning" title={version.warnings.join("\n")}>
                            {version.warnings.length} note{version.warnings.length === 1 ? "" : "s"}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="tabular-nums">{version.slideCount}</TableCell>
                    <TableCell className="text-sm text-gray-700">
                      {version.fileCount} · {formatBytes(version.totalBytes)}
                    </TableCell>
                    <TableCell className="text-sm text-gray-700">
                      {ENDPOINT_STATUS_LABEL[version.endpoint.status]}
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap text-gray-700">
                      {formatDistanceToNow(new Date(version.createdAt), { addSuffix: true })}
                      <span className="text-muted-foreground block text-xs">
                        {version.createdBy.name ?? version.createdBy.email}
                      </span>
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label="Actions" className="cursor-pointer">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => setReviewing(version.id)} className="cursor-pointer">
                            <Pencil className="h-4 w-4" />
                            Review
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => openPreview(version.id)} className="cursor-pointer">
                            <Eye className="h-4 w-4" />
                            Preview
                          </DropdownMenuItem>
                          {version.status !== "active" && (
                            <DropdownMenuItem
                              onClick={() => setConfirming({ kind: "publish", version })}
                              className="cursor-pointer"
                            >
                              <Rocket className="h-4 w-4" />
                              {version.status === "draft" ? "Publish" : "Put back"}
                            </DropdownMenuItem>
                          )}
                          {version.status === "draft" && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant="destructive"
                                onClick={() => setConfirming({ kind: "delete", version })}
                                className="cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                                Delete draft
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {reviewed && (
        <VersionDialog
          version={reviewed}
          endpointUrl={overview.endpointUrl}
          onPreview={() => openPreview(reviewed.id)}
          previewing={previewing}
          onPublish={() => setConfirming({ kind: "publish", version: reviewed })}
          onClose={() => setReviewing(null)}
        />
      )}

      <ConfirmDialog
        open={!!confirming}
        title={
          confirming?.kind === "delete"
            ? `Delete draft ${confirming.version.number}?`
            : `Publish version ${confirming?.version.number ?? ""}?`
        }
        confirmText={confirming?.kind === "delete" ? "Delete" : "Publish"}
        destructive={confirming?.kind === "delete"}
        pending={publish.isPending || remove.isPending}
        onConfirm={runConfirm}
        onCancel={() => setConfirming(null)}
      >
        {confirming?.kind === "delete" ? (
          <p>The draft is removed. It was never shown to investors.</p>
        ) : (
          <>
            <p>
              Every investor link opens <strong>{confirming?.version.label}</strong> from their next visit. A page
              someone already has open stays as it is.
            </p>
            {confirming?.version.endpoint.status === "missing" && (
              <p className="text-amber-700">
                ROOM.endpoint wasn&apos;t found in this page: visits will be recorded, but not the time per slide.
              </p>
            )}
            <p>Preview it first if you haven&apos;t.</p>
          </>
        )}
      </ConfirmDialog>
    </div>
  );
}
