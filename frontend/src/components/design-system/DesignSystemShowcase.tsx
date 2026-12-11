"use client";

import { useState } from "react";
import { Info, Sparkles, Trash2 } from "lucide-react";

import { Container } from "@/components/common/Container";
import { DestinationCard } from "@/components/common/DestinationCard";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { CardGridSkeleton } from "@/components/common/LoadingScreen";
import { SectionHeading } from "@/components/common/SectionHeading";
import { ServiceCategoryCard } from "@/components/common/ServiceCategoryCard";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Pagination } from "@/components/ui/pagination";
import { PasswordInput } from "@/components/ui/password-input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { SearchBar } from "@/components/ui/search-bar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { BRANDING } from "@/constants/branding";
import { SERVICE_CATEGORIES } from "@/constants/categories";
import { useToast } from "@/hooks/use-toast";

const SAMPLE_TABLE_ROWS = [
  { district: "Mysuru", category: "Heritage & Cultural", status: "Template Ready", code: "MYS-01" },
  { district: "Kodagu", category: "Rural Tourism", status: "Template Ready", code: "KDG-02" },
  { district: "Udupi", category: "Local Food & Coastal", status: "Template Ready", code: "UDP-03" },
  { district: "Vijayanagara", category: "Tourist Guides", status: "Template Ready", code: "VJN-04" },
];

export function DesignSystemShowcase() {
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [region, setRegion] = useState("malnad");
  const [accepted, setAccepted] = useState(true);
  const [travelPace, setTravelPace] = useState("relaxed");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [showSkeleton, setShowSkeleton] = useState(false);

  return (
    <div className="space-y-12 py-10 sm:py-14">
      <Container className="space-y-10">
        <div className="space-y-4">
          <Breadcrumbs
            items={[{ label: "Home", href: "/" }, { label: "Design System Showcase" }]}
          />
          <SectionHeading
            eyebrow="Development-Only Component Showcase"
            title="OoruNodi Karnataka Design System"
            titleKn="ಊರು ನೋಡಿ ವಿನ್ಯಾಸ ವ್ಯವಸ್ಥೆ ಮತ್ತು ಮರುಬಳಕೆ ಘಟಕಗಳು"
            description="Interactive verification suite for color tokens, typography, accessible controls, feedback states, and Karnataka card templates."
          />
        </div>

        {/* Color Tokens */}
        <Card>
          <CardHeader>
            <CardTitle>Semantic Color Palette</CardTitle>
            <CardDescription>
              Official Karnataka-inspired surface, primary, heritage, coastal, and status tokens.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {Object.entries(BRANDING.palette).map(([key, hex]) => (
              <div key={key} className="rounded-xl border border-border bg-white p-2.5">
                <div
                  className="h-12 w-full rounded-lg border border-border/60"
                  style={{ backgroundColor: hex }}
                />
                <p className="mt-2 truncate text-xs font-semibold text-ink">{key}</p>
                <p className="font-mono text-[11px] text-secondary-ink">{hex}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Buttons & Badges */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Buttons & Tooltips</CardTitle>
              <CardDescription>Primary, secondary, gold, outline, ghost, and destructive actions.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2.5">
              <Button variant="primary">Primary Action</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="gold">Heritage Gold</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="destructive">Destructive</Button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="secondary" size="icon" aria-label="Design system info">
                    <Info className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Accessible keyboard tooltip</TooltipContent>
              </Tooltip>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Badges & Semantic Variants</CardTitle>
              <CardDescription>Consistent status and regional highlights.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2">
              <Badge variant="forest">Forest Verified</Badge>
              <Badge variant="gold">Heritage Gold</Badge>
              <Badge variant="sunset">Sunset Spice</Badge>
              <Badge variant="coastal">Coastal Blue</Badge>
              <Badge variant="cultural">Cultural Red</Badge>
              <Badge variant="neutral">Neutral Phase 2+</Badge>
            </CardContent>
          </Card>
        </div>

        {/* Form Controls */}
        <Card>
          <CardHeader>
            <CardTitle>Form Inputs, Search, Selectors & Selection Controls</CardTitle>
            <CardDescription>Accessible labels, validation feedback, and keyboard focus states.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="space-y-4">
              <Input
                label="Business or Place Name"
                placeholder="e.g., Malnad Coffee Homestay"
                helperText="Uses accessible aria-describedby helper text."
              />
              <Input
                label="Validation Error Example"
                defaultValue="Invalid input"
                errorText="Please enter a valid Karnataka district name."
              />
              <PasswordInput
                label="Password Field Preview"
                placeholder="Enter password"
                helperText="Toggle visibility using the eye icon button."
              />
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label>Search Bar</Label>
                <SearchBar
                  value={searchQuery}
                  onChange={setSearchQuery}
                  onSearchSubmit={(val) =>
                    toast({
                      title: "Search submitted",
                      description: val ? `Query: "${val}"` : "Empty search query",
                      variant: "default",
                    })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label>Karnataka Region Dropdown</Label>
                <Select value={region} onValueChange={setRegion}>
                  <SelectTrigger aria-label="Select Karnataka region">
                    <SelectValue placeholder="Choose region" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="malnad">Malnad & Western Ghats</SelectItem>
                    <SelectItem value="karavali">Karavali Coast</SelectItem>
                    <SelectItem value="bayaluseeme">North & Heritage Bayaluseeme</SelectItem>
                    <SelectItem value="old-mysuru">Old Mysuru & Bengaluru</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <Checkbox
                  id="terms-preview"
                  checked={accepted}
                  onCheckedChange={(checked) => setAccepted(checked === true)}
                />
                <Label htmlFor="terms-preview" className="cursor-pointer font-medium">
                  Highlight eco-certified Karnataka stays
                </Label>
              </div>

              <div className="space-y-2">
                <Label>Travel Pace (Radio Group)</Label>
                <RadioGroup value={travelPace} onValueChange={setTravelPace} className="flex flex-wrap gap-4">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
                    <RadioGroupItem value="relaxed" />
                    Relaxed Heritage
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
                    <RadioGroupItem value="active" />
                    Active Adventure
                  </label>
                </RadioGroup>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Modals, Confirmations & Toasts */}
        <Card>
          <CardHeader>
            <CardTitle>Dialogs, Confirmations & Toast Notifications</CardTitle>
            <CardDescription>Interactive overlay and transient status components.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3">
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="primary">Open Modal Dialog</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>OoruNodi Modal Dialog</DialogTitle>
                  <DialogDescription>
                    Accessible Radix-backed modal dialog styled with warm cream and forest tokens.
                  </DialogDescription>
                </DialogHeader>
                <p className="mt-3 text-sm text-secondary-ink">
                  Phase 2 will use this dialog pattern for quick listing previews and filters.
                </p>
                <DialogFooter>
                  <Button variant="secondary" onClick={() => toast({ title: "Preview acknowledged", variant: "success" })}>
                    Test Toast
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
              <Trash2 className="size-4" />
              Open Confirmation Dialog
            </Button>

            <ConfirmDialog
              open={confirmOpen}
              onOpenChange={setConfirmOpen}
              title="Confirm template action?"
              description="This is a reusable confirmation dialog component preview. No real data is modified."
              confirmLabel="Proceed"
              destructive
              onConfirm={() =>
                toast({
                  title: "Confirmed",
                  description: "Confirmation callback executed cleanly.",
                  variant: "warning",
                })
              }
            />

            <Button
              variant="gold"
              onClick={() =>
                toast({
                  title: "OoruNodi Toast Notification",
                  description: "Explore Local. Discover More.",
                  variant: "success",
                })
              }
            >
              <Sparkles className="size-4" />
              Trigger Toast
            </Button>
          </CardContent>
        </Card>

        {/* Tabs, Table & Pagination */}
        <Card>
          <CardHeader>
            <CardTitle>Tabs, Data Table & Pagination</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <Tabs defaultValue="table">
              <TabsList>
                <TabsTrigger value="table">Directory Table</TabsTrigger>
                <TabsTrigger value="states">Feedback & Skeleton States</TabsTrigger>
              </TabsList>

              <TabsContent value="table" className="space-y-4">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Code</TableHead>
                      <TableHead>District</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {SAMPLE_TABLE_ROWS.map((row) => (
                      <TableRow key={row.code}>
                        <TableCell className="font-mono text-xs">{row.code}</TableCell>
                        <TableCell className="font-semibold">{row.district}</TableCell>
                        <TableCell>{row.category}</TableCell>
                        <TableCell>
                          <Badge variant="forest">{row.status}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <Pagination currentPage={page} totalPages={4} onPageChange={setPage} />
              </TabsContent>

              <TabsContent value="states" className="space-y-4">
                <div className="flex items-center gap-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowSkeleton((prev) => !prev)}
                  >
                    {showSkeleton ? "Hide Skeleton Grid" : "Preview Skeleton Loading"}
                  </Button>
                </div>
                {showSkeleton && <CardGridSkeleton count={3} />}
                <EmptyState
                  title="No listings in this preview filter"
                  description="Reusable empty state component for search results and dashboards."
                  actionLabel="Reset Filter"
                  onAction={() =>
                    toast({ title: "Filter reset", variant: "default" })
                  }
                />
                <ErrorState
                  title="Sample API Error State"
                  message="Standardized error banner with retry hook for resilient frontend screens."
                  code="SAMPLE_RETRY"
                  onRetry={() =>
                    toast({ title: "Retry triggered", variant: "info" as "default" })
                  }
                />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {/* Card Templates */}
        <div className="space-y-6">
          <SectionHeading
            title="Card Templates"
            description="Destination and service category templates."
          />
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <DestinationCard
              destination={{
                id: "mysuru-demo",
                name: "Mysuru Royal Heritage",
                nameKn: "ಮೈಸೂರು ಅರಮನೆ",
                district: "Mysuru",
                region: "Old Mysuru",
                category: "Cultural",
                summary: "Palace illuminations, silk weaving cooperatives, and heritage walks.",
                highlights: ["Mysuru Palace", "Silk Crafts", "Heritage Walk"],
                accentColor: "cultural",
                isPreview: true,
              }}
            />
            <ServiceCategoryCard category={SERVICE_CATEGORIES[0]!} />
          </div>
        </div>
      </Container>
    </div>
  );
}
