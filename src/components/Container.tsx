import { useEffect, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core"
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable"
import { AddCategoryDialog } from "@/components/AddCategoryDialog"
import { CategoryCardDragOverlay } from "@/components/CategoryCardDragOverlay"
import { LinkRowContent, type LinkCardListItem } from "@/components/LinkCardList"
import { linkDropAnimation, nestedSortableCollisionDetection } from "@/lib/dndSortable"
import { SortableCategoryCard } from "@/components/SortableCategoryCard"
import { AddFeaturedLink } from "@/components/AddFeaturedLink"
import { FeaturedLinksRow } from "@/components/FeaturedLinksRow"
import { NoticeBoardCard } from "@/components/NoticeBoardCard"
import { TeamLinkSearch } from "@/components/TeamLinkSearch"
import { TeamCategoryTree } from "@/components/TeamCategoryTree"
import { Footer } from "@/components/Footer"
import { WeatherWidget } from "@/components/weather/Weather"
import { PageTitle } from "./PageTitle"
import { useLinkStore } from "@/store/useLinkStore"

function findLinkInCategories(
  categories: { id: number; links: { id: number; title: string; url: string; color_key?: string | null }[] }[],
  linkId: number,
): LinkCardListItem | null {
  for (const c of categories) {
    const link = c.links.find((l) => l.id === linkId)
    if (link) {
      return {
        id: link.id,
        title: link.title,
        url: link.url,
        color_key: link.color_key ?? null,
      }
    }
  }
  return null
}

export function Container() {
  const categories = useLinkStore((state) => state.categories)
  const featuredLinks = useLinkStore((state) => state.featuredLinks)
  const fetchCategories = useLinkStore((state) => state.fetchCategories)
  const fetchFeaturedLinks = useLinkStore((state) => state.fetchFeaturedLinks)
  const fetchNotices = useLinkStore((state) => state.fetchNotices)
  const addFeaturedLink = useLinkStore((state) => state.addFeaturedLink)
  const deleteFeaturedLink = useLinkStore((state) => state.deleteFeaturedLink)
  const addLinkWithColor = useLinkStore((state) => state.addLinkWithColor)
  const deleteLink = useLinkStore((state) => state.deleteLink)
  const reorderLinks = useLinkStore((state) => state.reorderLinks)
  const reorderCategories = useLinkStore((state) => state.reorderCategories)
  const deleteCategory = useLinkStore((state) => state.deleteCategory)
  const recordFeaturedLinkClick = useLinkStore((state) => state.recordFeaturedLinkClick)

  const [activeDragId, setActiveDragId] = useState<string | null>(null)
  const [overlayMenuOpen, setOverlayMenuOpen] = useState<number | null>(null)
  const [overlayEditing, setOverlayEditing] = useState<LinkCardListItem | null>(null)
  const [addFeaturedOpen, setAddFeaturedOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  useEffect(() => {
    void Promise.all([fetchCategories(), fetchFeaturedLinks(), fetchNotices()])
  }, [fetchCategories, fetchFeaturedLinks, fetchNotices])

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 10 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 200,
        tolerance: 6,
      },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const handleAddLink = (categoryId: number, title: string, url: string, colorKey?: string | null) => {
    void addLinkWithColor(categoryId, title, {
      url: url.startsWith("http") ? url : `https://${url}`,
      colorKey,
    })
  }

  const handleDeleteLink = (linkId: number, title: string) => {
    if (!window.confirm(`${title} 링크를 삭제할까요?`)) return
    void deleteLink(linkId)
  }

  const handleDeleteFeaturedLink = (linkId: number, title: string) => {
    if (!window.confirm(`${title} 스포트라이트 링크를 삭제할까요?`)) return
    void deleteFeaturedLink(linkId)
  }

  const handleDeleteCategory = (categoryId: number) => {
    void deleteCategory(categoryId)
  }

  const handleReorderLinks = (categoryId: number, orderedLinkIds: number[]) => {
    void reorderLinks(categoryId, orderedLinkIds)
  }

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id))
  }

  const handleDragCancel = () => {
    setActiveDragId(null)
  }

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragId(null)
    const { active, over } = event
    if (!over) return

    const aid = String(active.id)
    const oid = String(over.id)
    if (aid === oid) return

    if (aid.startsWith("category-")) {
      if (!oid.startsWith("category-")) return
      const activeCatId = Number(aid.replace("category-", ""))
      const overCatId = Number(oid.replace("category-", ""))
      if (!Number.isFinite(activeCatId) || !Number.isFinite(overCatId)) return
      const oldIndex = categories.findIndex((c) => c.id === activeCatId)
      const newIndex = categories.findIndex((c) => c.id === overCatId)
      if (oldIndex < 0 || newIndex < 0) return
      const next = arrayMove(categories, oldIndex, newIndex)
      void reorderCategories(next.map((c) => c.id))
      return
    }

    if (aid.startsWith("link-")) {
      if (!oid.startsWith("link-")) return
      const activeLinkId = Number(aid.replace("link-", ""))
      const overLinkId = Number(oid.replace("link-", ""))
      if (!Number.isFinite(activeLinkId) || !Number.isFinite(overLinkId)) return

      const categoryId = active.data.current?.categoryId as number | undefined
      if (categoryId == null) return

      const cat = categories.find((c) => c.id === categoryId)
      if (!cat) return
      const linkItems = cat.links.filter((l) => l?.title != null)
      if (linkItems.length < 2) return
      if (!cat.links.some((l) => l.id === overLinkId)) return

      const oldIndex = linkItems.findIndex((l) => l.id === activeLinkId)
      const newIndex = linkItems.findIndex((l) => l.id === overLinkId)
      if (oldIndex < 0 || newIndex < 0) return

      const next = arrayMove(linkItems, oldIndex, newIndex)
      void reorderLinks(
        categoryId,
        next.map((l) => l.id),
      )
    }
  }

  const categorySortableIds = categories.map((c) => `category-${c.id}`)
  const categoryReorderEnabled = categories.length > 1

  const overlayLink =
    activeDragId?.startsWith("link-") && activeDragId
      ? findLinkInCategories(categories, Number(activeDragId.replace("link-", "")))
      : null

  const overlayCategory =
    activeDragId?.startsWith("category-") && activeDragId
      ? categories.find((c) => c.id === Number(activeDragId.replace("category-", "")))
      : null

  const grid = (
    <div className="grid grid-cols-1 gap-5 @min-[40rem]:grid-cols-[1.15fr_1fr] @min-[60rem]:grid-cols-[1.15fr_repeat(2,minmax(0,1fr))] @min-[80rem]:grid-cols-[1.15fr_repeat(3,minmax(0,1fr))] @min-[100rem]:grid-cols-[1.15fr_repeat(4,minmax(0,1fr))] xl:gap-8">
      <NoticeBoardCard />
      {categories.map((category, index) => (
        <SortableCategoryCard
          key={category.id}
          category={category}
          colorIndex={index}
          categoryReorderEnabled={categoryReorderEnabled}
          onAddLink={handleAddLink}
          onDeleteLink={handleDeleteLink}
          onReorderLinks={handleReorderLinks}
          onDeleteCategory={handleDeleteCategory}
        />
      ))}
    </div>
  )

  return (
    <div className="flex w-full flex-1 flex-col lg:flex-row">
      <aside aria-label="우리벨 사이드 영역" className={`bell-sidebar relative hidden shrink-0 bg-white/90 lg:block ${sidebarCollapsed ? "w-0 p-0" : "w-full border-b p-4 lg:w-75 lg:border-b-0 lg:border-r"}`}>
        <div className={`absolute right-0 top-0 z-20 translate-x-full ${sidebarCollapsed ? "" : "max-lg:right-4 max-lg:translate-x-0"}`}>
          <button
            type="button"
            aria-label={sidebarCollapsed ? "사이드바 펼치기" : "사이드바 접기"}
            title={sidebarCollapsed ? "사이드바 펼치기" : "사이드바 접기"}
            aria-expanded={!sidebarCollapsed}
            aria-controls="team-sidebar-content"
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            className="flex h-6 w-4 items-center justify-center border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-slate-400"
          >
            {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>
        <div id="team-sidebar-content" hidden={sidebarCollapsed}>
        <div className="mb-4">
          <WeatherWidget sidebar />
        </div>
        <TeamLinkSearch />
        <TeamCategoryTree />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
      <main className="@container min-w-0 flex-1 px-4 py-6 sm:px-6 sm:py-10 xl:px-10">
      <PageTitle />
      <FeaturedLinksRow
        links={
          featuredLinks.length > 0
            ? featuredLinks.map((link) => ({
                id: link.id,
                title: link.title,
                url: link.url,
                faviconKey: link.faviconKey?.trim() || undefined,
              }))
            : undefined
        }
        onAddClick={() => setAddFeaturedOpen(true)}
        onDeleteFeaturedLink={handleDeleteFeaturedLink}
        onBeforeOpenLink={(item) => {
          if (item.id != null && Number.isFinite(item.id)) recordFeaturedLinkClick(item.id)
        }}
      />
      <AddFeaturedLink
        open={addFeaturedOpen}
        onOpenChange={setAddFeaturedOpen}
        onAdd={addFeaturedLink}
      />
      <div className="mb-0 flex justify-end">
        <AddCategoryDialog />
      </div>

      {categories.length === 0 ? (
        grid
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={nestedSortableCollisionDetection}
          onDragStart={handleDragStart}
          onDragCancel={handleDragCancel}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={categorySortableIds} strategy={rectSortingStrategy}>
            {grid}
          </SortableContext>
          <DragOverlay dropAnimation={linkDropAnimation} zIndex={60}>
            {overlayLink ? (
              <div className="pointer-events-none min-w-85 scale-[1.015] cursor-grabbing rounded-[40px] shadow-[0_18px_42px_-16px_rgba(240,249,255,0.75),0_10px_22px_-10px_rgba(15,23,42,0.04),0_0_0_1px_rgba(240,249,255,0.65)]">
                <LinkRowContent
                  dragOverlay
                  link={overlayLink}
                  menuOpenLinkId={overlayMenuOpen}
                  editingLink={overlayEditing}
                  setEditingLink={setOverlayEditing}
                  setMenuOpenLinkId={setOverlayMenuOpen}
                  onDeleteLink={() => {}}
                />
              </div>
            ) : overlayCategory ? (
              <CategoryCardDragOverlay
                categoryName={overlayCategory.name}
                colorIndex={categories.findIndex((c) => c.id === overlayCategory.id)}
                links={overlayCategory.links.map((l) => ({
                  id: l.id,
                  title: l.title,
                  url: l.url,
                }))}
              />
            ) : null}
          </DragOverlay>
        </DndContext>
      )}
      </main>
      <Footer />
      </div>
    </div>
  )
}
