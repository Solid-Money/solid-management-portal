"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Eye, Loader2, Rocket } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUpdateInvestorRoomVersion } from "@/hooks/use-investor-room";
import { describeApiError } from "@/lib/api";
import {
  ENDPOINT_STATUS_LABEL,
  VERSION_STATUS_LABEL,
  VERSION_STATUS_VARIANT,
  formatBytes,
} from "@/lib/investor-room";
import type { InvestorRoomVersion } from "@/types/investor-room";

/**
 * What an upload was found to be, and the few things to settle before it
 * goes live: its name, how many slides the deck has (the views table's
 * columns), and which outside sites the page may load from.
 */
export function VersionDialog({
  version,
  endpointUrl,
  previewing,
  onPreview,
  onPublish,
  onClose,
}: {
  version: InvestorRoomVersion;
  endpointUrl: string;
  previewing: boolean;
  onPreview: () => void;
  onPublish: () => void;
  onClose: () => void;
}) {
  const update = useUpdateInvestorRoomVersion();
  const [label, setLabel] = useState(version.label);
  const [slideCount, setSlideCount] = useState(String(version.slideCount));
  const [allowed, setAllowed] = useState<string[]>(version.allowedOrigins);
  const [saveError, setSaveError] = useState<string | null>(null);

  const slides = Number(slideCount);
  // An emptied field is not 0 slides.
  const slidesValid = slideCount.trim() !== "" && Number.isInteger(slides) && slides >= 0 && slides <= 500;
  const dirty =
    label.trim() !== version.label ||
    slides !== version.slideCount ||
    allowed.length !== version.allowedOrigins.length ||
    allowed.some((origin) => !version.allowedOrigins.includes(origin));
  const origins = [...new Set([...version.externalOrigins, ...version.allowedOrigins])];

  const save = () => {
    if (!slidesValid || !label.trim()) return;
    setSaveError(null);
    update.mutate(
      { id: version.id, input: { label: label.trim(), slideCount: slides, allowedOrigins: allowed } },
      {
        onSuccess: () => toast.success(`Version ${version.number} saved`),
        onError: (error) => setSaveError(describeApiError(error)),
      },
    );
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !update.isPending) onClose();
      }}
    >
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Version {version.number}
            <Badge variant={VERSION_STATUS_VARIANT[version.status]}>{VERSION_STATUS_LABEL[version.status]}</Badge>
          </DialogTitle>
          <DialogDescription>
            {version.fileCount} files, {formatBytes(version.totalBytes)}, uploaded by{" "}
            {version.createdBy.name ?? version.createdBy.email}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 text-sm">
          <div className="space-y-1">
            <p className="flex items-center gap-2 font-medium text-gray-900">
              {version.endpoint.status === "missing" ? (
                <AlertTriangle className="h-4 w-4 text-amber-600" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              )}
              Events: {ENDPOINT_STATUS_LABEL[version.endpoint.status]}
            </p>
            {version.endpoint.status === "patched" && (
              <p className="text-muted-foreground">
                ROOM.endpoint was {version.endpoint.found ? <code>{version.endpoint.found}</code> : "empty"}; it
                now posts to <code>{endpointUrl}</code>.
              </p>
            )}
          </div>

          {version.warnings.length > 0 && (
            <ul className="list-disc space-y-1 rounded-md border border-amber-200 bg-amber-50 py-2 pr-3 pl-7 text-amber-900">
              {version.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="ir-v-label">Name</Label>
              <Input
                id="ir-v-label"
                value={label}
                maxLength={80}
                onChange={(event) => {
                  setLabel(event.target.value);
                  setSaveError(null);
                }}
                disabled={update.isPending}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ir-v-slides">Slides in the deck</Label>
              <Input
                id="ir-v-slides"
                type="number"
                min={0}
                max={500}
                value={slideCount}
                onChange={(event) => {
                  setSlideCount(event.target.value);
                  setSaveError(null);
                }}
                disabled={update.isPending}
              />
              {!slidesValid && <p className="text-xs text-red-600">A whole number from 0 to 500.</p>}
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-medium text-gray-900">Outside sites the page may load from</p>
            {origins.length === 0 ? (
              <p className="text-muted-foreground">None: the page loads only its own files.</p>
            ) : (
              <ul className="space-y-1.5">
                {origins.map((origin) => (
                  <li key={origin} className="flex items-center gap-2">
                    <Checkbox
                      id={`ir-origin-${origin}`}
                      checked={allowed.includes(origin)}
                      onCheckedChange={(checked) => {
                        setSaveError(null);
                        setAllowed((current) =>
                          checked === true
                            ? [...new Set([...current, origin])]
                            : current.filter((value) => value !== origin),
                        );
                      }}
                      disabled={update.isPending}
                    />
                    <Label htmlFor={`ir-origin-${origin}`} className="font-mono text-xs">
                      {origin}
                    </Label>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-muted-foreground text-xs">
              Fonts, scripts and images from a site left unticked are blocked. The page can only send data to
              the room.
            </p>
          </div>

          {saveError && (
            <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-red-700">
              Not saved: {saveError}
            </p>
          )}

          <details>
            <summary className="cursor-pointer font-medium text-gray-900">Files ({version.fileCount})</summary>
            <ul className="mt-2 max-h-48 overflow-y-auto font-mono text-xs text-gray-600">
              {version.files.map((file) => (
                <li key={file.path} className="flex justify-between gap-4">
                  <span className="truncate">{file.path}</span>
                  <span className="text-gray-400">{formatBytes(file.size)}</span>
                </li>
              ))}
            </ul>
          </details>
        </div>

        <DialogFooter className="flex-wrap gap-2">
          <Button variant="outline" onClick={onPreview} disabled={previewing} className="cursor-pointer">
            {previewing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
            Preview
          </Button>
          <Button
            variant="outline"
            onClick={save}
            disabled={!dirty || !slidesValid || !label.trim() || update.isPending}
            className="cursor-pointer"
          >
            {update.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Save changes
          </Button>
          {version.status !== "active" && (
            <Button onClick={onPublish} disabled={dirty || update.isPending} className="cursor-pointer">
              <Rocket className="h-4 w-4" />
              {version.status === "draft" ? "Publish" : "Put back"}
            </Button>
          )}
        </DialogFooter>
        {dirty && version.status !== "active" && (
          <p className="text-muted-foreground text-right text-xs">Save your changes before publishing.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
