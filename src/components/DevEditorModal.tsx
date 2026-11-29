import { useMemo, useState } from 'react';
import { DevObjectCategory, DevObjectInfo } from '../engine/main';

interface DevEditorModalProps {
  items: DevObjectInfo[];
  selectedItem: DevObjectInfo | null;
  playerPos: { x: number; y: number; z: number };
  persist: boolean;
  onSelect: (id: string | null) => void;
  onPickCrosshair: () => void;
  onDelete: (id: string) => void;
  onRestore: (id: string) => void;
  onRestoreAll: () => void;
  onTogglePersist: (enabled: boolean) => void;
  onClose: () => void;
}

type FilterTab = 'all' | DevObjectCategory | 'deleted';

const CATEGORY_LABELS: Record<DevObjectCategory, string> = {
  prop: 'Проп',
  vehicle: 'Техника',
  container: 'Конт.',
  building: 'Здание',
  landmark: 'Объект',
};

const TABS: { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'prop', label: 'Пропсы' },
  { id: 'vehicle', label: 'Техника' },
  { id: 'container', label: 'Контейнеры' },
  { id: 'building', label: 'Здания' },
  { id: 'landmark', label: 'Объекты' },
  { id: 'deleted', label: 'Удалённые' },
];

export function DevEditorModal({
  items,
  selectedItem,
  playerPos,
  persist,
  onSelect,
  onPickCrosshair,
  onDelete,
  onRestore,
  onRestoreAll,
  onTogglePersist,
  onClose,
}: DevEditorModalProps) {
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<FilterTab>('all');
  const [nearbyOnly, setNearbyOnly] = useState(false);
  const [copied, setCopied] = useState(false);

  const deletedItems = useMemo(() => items.filter((it) => it.deleted), [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const withDist = items
      .filter((it) => {
        if (tab === 'deleted') {
          if (!it.deleted) return false;
        } else {
          if (it.deleted) return false;
          if (tab !== 'all' && it.category !== tab) return false;
        }
        if (q) {
          const hay = `${it.id} ${it.name} ${it.zone}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((it) => {
        const dist = Math.hypot(it.x - playerPos.x, it.y - playerPos.y, it.z - playerPos.z);
        return { ...it, dist };
      })
      .filter((it) => (!nearbyOnly ? true : it.dist <= 25));

    if (nearbyOnly) {
      withDist.sort((a, b) => a.dist - b.dist);
    }
    return withDist;
  }, [items, tab, search, nearbyOnly, playerPos.x, playerPos.y, playerPos.z]);

  const handleCopyDeletedIds = async () => {
    const ids = deletedItems.map((d) => d.id);
    const payload = JSON.stringify(ids, null, 2);
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // fallback: ignore if clipboard blocked
    }
  };

  const selectedDist = selectedItem
    ? Math.hypot(selectedItem.x - playerPos.x, selectedItem.y - playerPos.y, selectedItem.z - playerPos.z)
    : null;

  return (
    <div
      data-testid="secret-dev-editor"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className="pointer-events-auto fixed top-20 left-4 bottom-4 z-40 flex w-[370px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded border border-[#FF4D4D]/55 bg-[#12100E]/96 text-xs text-[#F2E5CE] shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#D4B483]/20 bg-[#1A1612] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <span className="rounded-xs bg-[#FF4D4D]/20 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#FF7878]">
            DEV
          </span>
          <span className="font-bold tracking-wider text-[#F4E9D4]">РЕДАКТОР КАРТЫ</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Закрыть (F9 / ~ / Esc)"
          className="rounded px-1.5 py-0.5 text-[#C9A56B] hover:bg-[#2A241C] hover:text-white"
        >
          ✕
        </button>
      </div>

      {/* Hint bar */}
      <div className="border-b border-[#D4B483]/15 bg-[#16130F] px-3.5 py-1.5 text-[11px] text-[#C9A56B]">
        Клик по модели в мире выбирает её · <span className="font-mono text-[#F2E5CE]">[Del]</span> удалить
      </div>

      {/* Selected Object Card */}
      <div className="border-b border-[#D4B483]/20 bg-[#171410] p-3">
        {selectedItem && !selectedItem.deleted ? (
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-bold text-[#FFE0A3]">{selectedItem.name}</div>
                <div className="truncate font-mono text-[10px] text-[#A89980]">
                  {selectedItem.id} · {CATEGORY_LABELS[selectedItem.category]} · {selectedItem.zone}
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-[#8F836F]">
                  XYZ ({selectedItem.x.toFixed(1)}, {selectedItem.y.toFixed(1)}, {selectedItem.z.toFixed(1)})
                  {selectedDist !== null ? ` · ${selectedDist.toFixed(1)} м` : ''}
                  {selectedItem.colliderId ? ' · с коллизией' : ''}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onDelete(selectedItem.id)}
                className="flex-1 rounded-xs bg-[#D9482B] px-2.5 py-1.5 text-[11px] font-bold tracking-wide text-white transition-colors hover:bg-[#EE5637]"
              >
                Удалить [Del]
              </button>
              <button
                type="button"
                onClick={onPickCrosshair}
                className="rounded-xs border border-[#D4B483]/30 bg-[#231E18] px-2.5 py-1.5 text-[11px] font-semibold text-[#F2E5CE] hover:bg-[#312A21]"
              >
                По прицелу
              </button>
              <button
                type="button"
                onClick={() => onSelect(null)}
                className="rounded-xs border border-[#D4B483]/25 bg-[#1C1813] px-2 py-1.5 text-[11px] text-[#C9A56B] hover:text-white"
              >
                Снять
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#A89980]">
              Объект не выбран — кликните модель на сцене или выберите из списка
            </span>
            <button
              type="button"
              onClick={onPickCrosshair}
              className="shrink-0 rounded-xs border border-[#D4B483]/35 bg-[#231E18] px-2.5 py-1 text-[11px] font-semibold text-[#F2E5CE] hover:bg-[#312A21]"
            >
              По прицелу
            </button>
          </div>
        )}
      </div>

      {/* Search & Filters */}
      <div className="space-y-2 border-b border-[#D4B483]/15 p-3">
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.code !== 'F9' && !(e.ctrlKey && e.shiftKey && e.code === 'KeyD')) {
                e.stopPropagation();
              }
            }}
            placeholder="Поиск по названию, ID, зоне..."
            className="min-w-0 flex-1 rounded-xs border border-[#D4B483]/30 bg-[#1D1914] px-2.5 py-1.5 text-xs text-[#F2E5CE] placeholder-[#7D7262] focus:border-[#FF4D4D] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setNearbyOnly((v) => !v)}
            className={`shrink-0 rounded-xs border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
              nearbyOnly
                ? 'border-[#4EE38A] bg-[#4EE38A]/20 text-[#B8F5D0]'
                : 'border-[#D4B483]/25 bg-[#1D1914] text-[#C9A56B] hover:bg-[#29231B]'
            }`}
          >
            &lt; 25 м
          </button>
        </div>

        <div className="flex flex-wrap gap-1">
          {TABS.map((t) => {
            const active = tab === t.id;
            const label = t.id === 'deleted' ? `${t.label} (${deletedItems.length})` : t.label;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-xs px-2 py-1 text-[10px] font-bold tracking-wide transition-colors ${
                  active
                    ? t.id === 'deleted'
                      ? 'bg-[#D9482B] text-white'
                      : 'bg-[#D4B483] text-[#15120E]'
                    : 'bg-[#211C16] text-[#C9A56B] hover:bg-[#2D261E] hover:text-[#F2E5CE]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable List */}
      <div className="flex-1 space-y-1 overflow-y-auto p-2.5">
        {filteredItems.length === 0 ? (
          <div className="py-8 text-center text-[11px] text-[#8F836F]">
            {tab === 'deleted' ? 'Нет удалённых объектов' : 'Ничего не найдено'}
          </div>
        ) : (
          filteredItems.slice(0, 150).map((it) => {
            const isSelected = selectedItem?.id === it.id;
            return (
              <div
                key={it.id}
                className={`flex items-center justify-between gap-2 rounded-xs border px-2.5 py-1.5 ${
                  isSelected
                    ? 'border-[#FF4D4D] bg-[#2D1B18]'
                    : 'border-[#D4B483]/15 bg-[#1A1612] hover:border-[#D4B483]/35'
                }`}
              >
                <button
                  type="button"
                  disabled={it.deleted}
                  onClick={() => onSelect(it.id)}
                  className="min-w-0 flex-1 text-left disabled:cursor-default"
                >
                  <div className="truncate font-semibold text-[#F2E5CE]">{it.name}</div>
                  <div className="truncate font-mono text-[10px] text-[#9E907A]">
                    {it.id} · {it.zone} · {it.dist.toFixed(0)}м
                  </div>
                </button>
                {it.deleted ? (
                  <button
                    type="button"
                    onClick={() => onRestore(it.id)}
                    className="shrink-0 rounded-xs border border-[#4EE38A]/45 bg-[#1B2B22] px-2 py-1 text-[10px] font-bold text-[#9DF0BE] hover:bg-[#253D2F]"
                  >
                    Вернуть
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onDelete(it.id)}
                    className="shrink-0 rounded-xs bg-[#3A1E19] px-2 py-1 text-[10px] font-bold text-[#FF9E8D] hover:bg-[#D9482B] hover:text-white"
                  >
                    Удалить
                  </button>
                )}
              </div>
            );
          })
        )}
        {filteredItems.length > 150 && (
          <div className="pt-1 text-center text-[10px] text-[#8F836F]">
            Показаны первые 150 из {filteredItems.length}. Уточните поиск.
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="space-y-2 border-t border-[#D4B483]/20 bg-[#171410] p-3">
        <label className="flex cursor-pointer items-center justify-between text-[11px] text-[#E6D5B8]">
          <span>Сохранять удаления в браузере</span>
          <input
            type="checkbox"
            checked={persist}
            onChange={(e) => onTogglePersist(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#D9482B]"
          />
        </label>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={deletedItems.length === 0}
            onClick={handleCopyDeletedIds}
            className="flex-1 rounded-xs border border-[#D4B483]/30 bg-[#231E18] py-1.5 text-[11px] font-semibold text-[#F2E5CE] hover:bg-[#312A21] disabled:opacity-40"
          >
            {copied ? 'Скопировано!' : `Копировать ID (${deletedItems.length})`}
          </button>
          <button
            type="button"
            disabled={deletedItems.length === 0}
            onClick={onRestoreAll}
            className="rounded-xs border border-[#4EE38A]/35 bg-[#1B2A21] px-2.5 py-1.5 text-[11px] font-semibold text-[#A7F0C5] hover:bg-[#243B2D] disabled:opacity-40"
          >
            Вернуть всё
          </button>
        </div>
      </div>
    </div>
  );
}
