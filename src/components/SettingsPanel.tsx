import { invoke } from "@tauri-apps/api/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { checkGlobalShortcut, chooseBackgroundImage } from "../features/settings/api";
import type {
  AppConfig,
  BackgroundFit,
  ThemeOption,
  ViewMode,
} from "../features/settings/types";

type ColorThemeMode = "light" | "dark";
type SettingsTab = "appearance" | "editor" | "window" | "shortcuts" | "sync";
import {
  formatHeldKeys,
  hotkeyToConfigString,
  isValidGlobalShortcut,
  shortcutPlatform,
} from "../features/settings/shortcutRecorder";
import { useShortcutRecorder } from "../features/settings/useShortcutRecorder";
import { normalizeHexColor } from "../features/settings/tileColor";
import { HexColorInput, HexColorPicker } from "react-colorful";
import { applyTheme, resolvedTheme, watchSystemTheme } from "../features/settings/theme";
import {
  webdavGetConfig,
  webdavRestore,
  webdavSetConfig,
  webdavSyncNow,
  webdavTest,
} from "../features/settings/webdav";
import { createPortal } from "react-dom";
import { SlidingButtonGroup } from "./SlidingButtonGroup";

const HARMONY_FONT_LICENSE_URL = new URL("../assets/fonts/LICENSE_Fonts", import.meta.url).href;

interface SettingsPanelProps {
  config: AppConfig;
  onChange: (config: AppConfig) => void;
  onMigrateDataDir: () => void;
  onClose: () => void;
}

export function SettingsPanel({ config, onChange, onMigrateDataDir, onClose }: SettingsPanelProps) {
  const { t } = useTranslation();
  const setConfigValue = <Key extends keyof AppConfig>(key: Key, value: AppConfig[Key]) => {
    onChange({ ...config, [key]: value });
  };
  const [colorThemeMode, setColorThemeMode] = useState<ColorThemeMode>(resolvedTheme());
  const colorThemeModes = useMemo<Array<{ value: ColorThemeMode; label: string }>>(
    () => [
      { value: "light", label: t("settings.colors.light", { defaultValue: "浅色" }) },
      { value: "dark", label: t("settings.colors.dark", { defaultValue: "深色" }) },
    ],
    [t],
  );
  const themeOptions = useMemo<Array<{ value: ThemeOption; label: string }>>(
    () => [
      { value: "light", label: t("settings.theme.light", { defaultValue: "浅色" }) },
      { value: "dark", label: t("settings.theme.dark", { defaultValue: "深色" }) },
      {
        value: "system",
        label: t("settings.theme.system", { defaultValue: "跟随系统" }),
      },
    ],
    [t],
  );
  const viewModes = useMemo<Array<{ value: ViewMode; label: string }>>(
    () => [
      { value: "edit", label: t("settings.defaultView.edit", { defaultValue: "编辑" }) },
      { value: "split", label: t("settings.defaultView.split", { defaultValue: "分栏" }) },
      {
        value: "preview",
        label: t("settings.defaultView.preview", { defaultValue: "预览" }),
      },
    ],
    [t],
  );
  const backgroundFits = useMemo<Array<{ value: BackgroundFit; label: string }>>(
    () => [
      { value: "cover", label: t("settings.background.fit.cover", { defaultValue: "填充" }) },
      { value: "contain", label: t("settings.background.fit.contain", { defaultValue: "完整" }) },
      { value: "repeat", label: t("settings.background.fit.repeat", { defaultValue: "平铺" }) },
    ],
    [t],
  );

  const [tab, setTab] = useState<SettingsTab>("appearance");
  const scrollRef = useRef<HTMLDivElement>(null);
  const settingsTabs = useMemo<Array<{ value: SettingsTab; label: string }>>(
    () => [
      { value: "appearance", label: t("settings.tabs.appearance", { defaultValue: "外观" }) },
      { value: "editor", label: t("settings.tabs.editor", { defaultValue: "编辑" }) },
      { value: "window", label: t("settings.tabs.window", { defaultValue: "窗口磁贴" }) },
      { value: "shortcuts", label: t("settings.tabs.shortcuts", { defaultValue: "快捷键" }) },
      { value: "sync", label: t("settings.tabs.sync", { defaultValue: "同步数据" }) },
    ],
    [t],
  );

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [tab]);

  return (
    <aside className="w-[360px] h-full shrink-0 border-l border-paper-deep/30 bg-cloud flex flex-col">
      <div className="flex items-center justify-between h-10 px-3.5 border-b border-paper-deep/25">
        <h2 className="text-[15px] font-display font-semibold text-ink-soft">
          {t("settings.title", { defaultValue: "应用设置" })}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 flex items-center justify-center rounded-lg text-ink-ghost hover:text-ink-soft hover:bg-paper-warm transition-colors cursor-pointer"
          title={t("settings.closeTitle", { defaultValue: "关闭设置" })}
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          >
            <path d="M2 2l8 8M10 2l-8 8" />
          </svg>
        </button>
      </div>

      <div className="px-3 pt-2 pb-1.5 shrink-0">
        <SlidingButtonGroup
          options={settingsTabs}
          value={tab}
          onChange={setTab}
          buttonClassName="h-7"
        />
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 pb-3 pt-1 space-y-3">
        {tab === "appearance" && (
          <>
            <section className="space-y-1">
              <label className="block text-[12px] font-medium font-body text-ink-faint">
                {t("settings.theme.label", { defaultValue: "主题" })}
              </label>
              <SlidingButtonGroup
                options={themeOptions}
                value={config.theme}
                onChange={(v: ThemeOption) => {
                  setConfigValue("theme", v);
                  applyTheme(v);
                  watchSystemTheme(v);
                }}
              />
            </section>

            <section className="space-y-1">
              <label className="block text-[12px] font-medium font-body text-ink-faint">
                {t("settings.colors.label", { defaultValue: "颜色" })}
              </label>
              <SlidingButtonGroup
                options={colorThemeModes}
                value={colorThemeMode}
                onChange={(v: ColorThemeMode) => setColorThemeMode(v)}
              />
              <ColorRow
                label={t("settings.colors.mainWindow", { defaultValue: "主窗口背景" })}
                value={
                  colorThemeMode === "dark" ? config.mainWindowColorDark : config.mainWindowColorLight
                }
                onChange={(value) =>
                  setConfigValue(
                    colorThemeMode === "dark" ? "mainWindowColorDark" : "mainWindowColorLight",
                    value,
                  )
                }
              />
              <ColorRow
                label={t("settings.colors.noteList", { defaultValue: "笔记列表背景" })}
                value={
                  colorThemeMode === "dark" ? config.noteListColorDark : config.noteListColorLight
                }
                onChange={(value) =>
                  setConfigValue(
                    colorThemeMode === "dark" ? "noteListColorDark" : "noteListColorLight",
                    value,
                  )
                }
              />
              <ColorRow
                label={t("settings.colors.tileBg", { defaultValue: "磁贴背景" })}
                value={colorThemeMode === "dark" ? config.tileColorDark : config.tileColorLight}
                onChange={(value) =>
                  setConfigValue(
                    colorThemeMode === "dark" ? "tileColorDark" : "tileColorLight",
                    value,
                  )
                }
              />
              <ColorRow
                label={t("settings.colors.tileText", { defaultValue: "磁贴文字颜色" })}
                value={colorThemeMode === "dark" ? config.tileTextColorDark : config.tileTextColorLight}
                onChange={(value) =>
                  setConfigValue(
                    colorThemeMode === "dark" ? "tileTextColorDark" : "tileTextColorLight",
                    value,
                  )
                }
              />
              <p className="text-[10px] leading-relaxed text-ink-ghost/75">
                {t("settings.colors.hint", {
                  defaultValue:
                    "浅色/深色主题各自一套颜色互不影响；留空跟随该主题默认；设置项底色随列表颜色自动加深",
                })}
              </p>
            </section>

            <section className="space-y-1">
              <label className="block text-[12px] font-medium font-body text-ink-faint">
                {t("settings.fontSize.editor", { defaultValue: "编辑器字号" })}
              </label>
              <div className="flex items-center gap-2.5 h-7 rounded-lg px-2 bg-paper-warm/45 border border-paper-deep/25">
                <input
                  type="range"
                  min={8}
                  max={30}
                  step={1}
                  value={config.fontSize ?? 14}
                  onChange={(event) => setConfigValue("fontSize", Number(event.target.value))}
                  className="flex-1 h-1 accent-bamboo cursor-pointer appearance-none bg-transparent [&::-webkit-slider-runnable-track]:h-[3px] [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-paper-deep/50 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-bamboo [&::-webkit-slider-thumb]:-mt-[4.5px] [&::-webkit-slider-thumb]:shadow-[0_1px_3px_rgba(0,0,0,0.15)]"
                />
                <span className="text-[12px] font-mono text-ink-soft tabular-nums w-8 text-right">
                  {config.fontSize ?? 14}px
                </span>
              </div>
            </section>

            <section className="space-y-1">
              <label className="block text-[12px] font-medium font-body text-ink-faint">
                {t("settings.fontSize.surface", { defaultValue: "小窗/磁贴字号" })}
              </label>
              <div className="flex items-center gap-2.5 h-7 rounded-lg px-2 bg-paper-warm/45 border border-paper-deep/25">
                <input
                  type="range"
                  min={8}
                  max={30}
                  step={1}
                  value={config.surfaceFontSize ?? 14}
                  onChange={(event) => setConfigValue("surfaceFontSize", Number(event.target.value))}
                  className="flex-1 h-1 accent-bamboo cursor-pointer appearance-none bg-transparent [&::-webkit-slider-runnable-track]:h-[3px] [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-paper-deep/50 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-bamboo [&::-webkit-slider-thumb]:-mt-[4.5px] [&::-webkit-slider-thumb]:shadow-[0_1px_3px_rgba(0,0,0,0.15)]"
                />
                <span className="text-[12px] font-mono text-ink-soft tabular-nums w-8 text-right">
                  {config.surfaceFontSize ?? 14}px
                </span>
              </div>
            </section>

            <section className="space-y-1">
              <label className="block text-[12px] font-medium font-body text-ink-faint">
                {t("settings.defaultView.label", { defaultValue: "默认视图" })}
              </label>
              <SlidingButtonGroup
                options={viewModes}
                value={config.defaultViewMode}
                onChange={(v) => setConfigValue("defaultViewMode", v)}
              />
            </section>

            <section className="space-y-1">
              <label className="block text-[12px] font-medium font-body text-ink-faint">
                {t("settings.background.label", { defaultValue: "背景图片" })}
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={
                    (config.backgroundImagePath &&
                      (localStorage.getItem("backgroundImageName") ||
                        config.backgroundImagePath.split(/[/\\]/).pop())) ||
                    t("settings.background.default", { defaultValue: "默认背景" })
                  }
                  readOnly
                  className="min-w-0 flex-1 h-7 px-2.5 rounded-lg bg-paper-warm/70 border border-paper-deep/40 text-[11px] font-mono text-ink-faint truncate"
                />
                <button
                  type="button"
                  onClick={() => {
                    void chooseBackgroundImage().then(async (path) => {
                      if (!path) return;
                      const originalName = path.split(/[/\\]/).pop() ?? "";
                      const saved = await invoke<string>("copy_background_image", {
                        sourcePath: path,
                      });
                      localStorage.setItem("backgroundImageName", originalName);
                      setConfigValue("backgroundImagePath", saved);
                    });
                  }}
                  className="h-7 px-3 rounded-lg border border-paper-deep/45 text-[11px] text-ink-faint hover:text-bamboo hover:bg-bamboo-mist/50 transition-colors cursor-pointer"
                >
                  {t("settings.background.choose", { defaultValue: "选择" })}
                </button>
                {config.backgroundImagePath && (
                  <button
                    type="button"
                    onClick={() => {
                      localStorage.removeItem("backgroundImageName");
                      setConfigValue("backgroundImagePath", "");
                    }}
                    className="h-7 px-3 rounded-lg border border-red-400/40 text-[11px] text-red-400 hover:bg-red-400/10 transition-colors cursor-pointer"
                  >
                    {t("settings.background.clear", { defaultValue: "清除" })}
                  </button>
                )}
              </div>
              <SlidingButtonGroup
                options={backgroundFits}
                value={config.backgroundFit ?? "cover"}
                onChange={(value: BackgroundFit) => setConfigValue("backgroundFit", value)}
              />
              <RangeRow
                label={t("settings.background.dim", { defaultValue: "遮罩" })}
                value={config.backgroundDim ?? 0.25}
                min={0}
                max={1}
                step={0.01}
                format={(value) => `${Math.round(value * 100)}%`}
                onChange={(value) => setConfigValue("backgroundDim", value)}
              />
              <RangeRow
                label={t("settings.background.scale", { defaultValue: "缩放" })}
                value={config.backgroundScale ?? 1}
                min={0.5}
                max={2}
                step={0.05}
                format={(value) => `${Math.round(value * 100)}%`}
                onChange={(value) => setConfigValue("backgroundScale", value)}
              />
              <RangeRow
                label={t("settings.background.positionX", { defaultValue: "横向" })}
                value={config.backgroundPositionX ?? 50}
                min={0}
                max={100}
                step={1}
                format={(value) => `${value}%`}
                onChange={(value) => setConfigValue("backgroundPositionX", value)}
              />
              <RangeRow
                label={t("settings.background.positionY", { defaultValue: "纵向" })}
                value={config.backgroundPositionY ?? 50}
                min={0}
                max={100}
                step={1}
                format={(value) => `${value}%`}
                onChange={(value) => setConfigValue("backgroundPositionY", value)}
              />
              <RangeRow
                label={t("settings.background.blur", { defaultValue: "模糊" })}
                value={config.backgroundBlur ?? 0}
                min={0}
                max={20}
                step={1}
                format={(value) => `${value}px`}
                onChange={(value) => setConfigValue("backgroundBlur", value)}
              />
            </section>
          </>
        )}

        {tab === "editor" && (
          <>
            <section className="space-y-1">
              <label className="block text-[12px] font-medium font-body text-ink-faint">
                {t("settings.tabIndentSize", { defaultValue: "Tab 缩进宽度" })}
              </label>
              <div className="flex items-center gap-2.5 h-7 rounded-lg px-2 bg-paper-warm/45 border border-paper-deep/25">
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={1}
                  value={config.tabIndentSize ?? 2}
                  onChange={(event) => setConfigValue("tabIndentSize", Number(event.target.value))}
                  className="flex-1 h-1 accent-bamboo cursor-pointer appearance-none bg-transparent [&::-webkit-slider-runnable-track]:h-[3px] [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-paper-deep/50 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-bamboo [&::-webkit-slider-thumb]:-mt-[4.5px] [&::-webkit-slider-thumb]:shadow-[0_1px_3px_rgba(0,0,0,0.15)]"
                />
                <span className="text-[12px] font-mono text-ink-soft tabular-nums w-10 text-right">
                  {config.tabIndentSize ?? 2}
                </span>
              </div>
            </section>

            <section className="space-y-1">
              <ToggleRow
                label={t("settings.autoSave.note", { defaultValue: "自动保存笔记" })}
                checked={config.noteAutoSave}
                onChange={(checked) => setConfigValue("noteAutoSave", checked)}
              />
              <ToggleRow
                label={t("settings.autoSave.surface", { defaultValue: "小窗笔记自动保存" })}
                checked={config.noteSurfaceAutoSave}
                onChange={(checked) => setConfigValue("noteSurfaceAutoSave", checked)}
              />
              <ToggleRow
                label={t("settings.autoSave.externalFile", { defaultValue: "外部文件自动保存" })}
                checked={config.externalFileAutoSave}
                onChange={(checked) => setConfigValue("externalFileAutoSave", checked)}
              />
              <ToggleRow
                label={t("settings.renderHtmlMarkdown", { defaultValue: "允许 HTML 标签渲染" })}
                checked={config.renderHtmlMarkdown}
                onChange={(checked) => setConfigValue("renderHtmlMarkdown", checked)}
              />
              <ToggleRow
                label={t("settings.splitScrollSync", { defaultValue: "分栏同步滚动" })}
                checked={config.splitScrollSync ?? true}
                onChange={(checked) => setConfigValue("splitScrollSync", checked)}
              />
            </section>
          </>
        )}

        {tab === "window" && (
          <section className="space-y-1">
            <ToggleRow
              label={t("settings.closeToTray", { defaultValue: "关闭到托盘" })}
              checked={config.closeToTray}
              onChange={(checked) => setConfigValue("closeToTray", checked)}
            />
            <ToggleRow
              label={t("settings.autostart", { defaultValue: "开机自启" })}
              checked={config.autostart}
              onChange={(checked) => setConfigValue("autostart", checked)}
            />
            <ToggleRow
              label={t("settings.rememberSurfaceSize", { defaultValue: "记住小窗尺寸" })}
              checked={config.rememberSurfaceSize}
              onChange={(checked) => setConfigValue("rememberSurfaceSize", checked)}
            />
            <ToggleRow
              label={t("settings.notepadAlwaysOnTop", { defaultValue: "小窗默认置顶" })}
              checked={config.notepadAlwaysOnTop ?? false}
              onChange={(checked) => setConfigValue("notepadAlwaysOnTop", checked)}
            />
            <ToggleRow
              label={t("settings.tileRenderMarkdown", { defaultValue: "磁贴渲染 Markdown" })}
              checked={config.tileRenderMarkdown}
              onChange={(checked) => setConfigValue("tileRenderMarkdown", checked)}
            />
            <ToggleRow
              label={t("settings.tileDoubleClickToEdit", { defaultValue: "双击磁贴进入编辑" })}
              checked={config.tileDoubleClickToEdit ?? false}
              onChange={(checked) => setConfigValue("tileDoubleClickToEdit", checked)}
            />
            <ToggleRow
              label={t("settings.tileSaveReturnsToPin", { defaultValue: "保存后回到磁贴" })}
              checked={config.tileSaveReturnsToPin ?? false}
              onChange={(checked) => setConfigValue("tileSaveReturnsToPin", checked)}
            />
            <ToggleRow
              label={t("settings.tileCtrlClose", { defaultValue: "Ctrl+右键快速关闭磁贴" })}
              checked={config.tileCtrlClose}
              onChange={(checked) => setConfigValue("tileCtrlClose", checked)}
            />
            <ToggleRow
              label={t("settings.openAtCursor", { defaultValue: "快捷键打开时跟随鼠标位置" })}
              checked={config.openAtCursor ?? true}
              onChange={(checked) => setConfigValue("openAtCursor", checked)}
            />
          </section>
        )}

        {tab === "shortcuts" && (
          <section className="space-y-2">
            <div className="space-y-1">
              <label className="block text-[12px] font-medium font-body text-ink-faint">
                {t("settings.quickNoteShortcut", { defaultValue: "快捷记录快捷键" })}
              </label>
              <ShortcutRecorder
                value={config.globalShortcut}
                onChange={(v) => setConfigValue("globalShortcut", v)}
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[12px] font-medium font-body text-ink-faint">
                {t("settings.visibilityShortcut", { defaultValue: "显示/隐藏主窗口" })}
              </label>
              <ShortcutRecorder
                value={config.toggleVisibilityShortcut}
                onChange={(v) => setConfigValue("toggleVisibilityShortcut", v)}
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[12px] font-medium font-body text-ink-faint">
                {t("settings.showTilesShortcut", { defaultValue: "置顶/置底磁贴" })}
              </label>
              <ShortcutRecorder
                value={config.showTilesShortcut}
                onChange={(v) => setConfigValue("showTilesShortcut", v)}
              />
            </div>
          </section>
        )}

        {tab === "sync" && (
          <>
            <WebdavSettings />

            <section className="space-y-1">
              <label className="block text-[12px] font-medium font-body text-ink-faint">
                {t("settings.dataDir", { defaultValue: "数据目录" })}
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={config.dataDir}
                  readOnly
                  className="min-w-0 flex-1 h-7 px-2.5 rounded-lg bg-paper-warm/70 border border-paper-deep/40 text-[11px] font-mono text-ink-faint truncate"
                />
                <button
                  type="button"
                  onClick={onMigrateDataDir}
                  className="h-7 px-3 rounded-lg border border-paper-deep/45 text-[11px] text-ink-faint hover:text-bamboo hover:bg-bamboo-mist/50 transition-colors cursor-pointer"
                >
                  {t("settings.selectFolder", { defaultValue: "选择文件夹" })}
                </button>
              </div>
            </section>

            <section className="pt-2 border-t border-paper-deep/25">
              <p className="text-[10px] leading-relaxed text-ink-ghost/75">
                <span>
                  {t("settings.fontNotice", {
                    defaultValue:
                      "Uses HarmonyOS Sans SC font. Copyright 2021 Huawei Device Co., Ltd. Licensed under HarmonyOS Sans Fonts License Agreement.",
                  })}
                </span>{" "}
                <a
                  href={HARMONY_FONT_LICENSE_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-2 hover:text-ink-faint"
                >
                  HarmonyOS Sans Fonts License Agreement
                </a>
              </p>
            </section>
          </>
        )}
      </div>
    </aside>
  );
}

/** 紧凑下拉选择：用于选项较多的设置（如定时同步） */
function SettingsSelect({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0, width: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const current = options.find((option) => option.value === value) ?? options[0];

  const toggleMenu = () => {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = btnRef.current?.getBoundingClientRect();
    if (!rect) return;
    const menuHeight = options.length * 28 + 8;
    const below = rect.bottom + 4;
    const top =
      below + menuHeight > window.innerHeight ? Math.max(8, rect.top - menuHeight - 4) : below;
    setPos({ left: rect.left, top, width: rect.width });
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const handleDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || btnRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleDown);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleDown);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={toggleMenu}
        className="h-7 min-w-[92px] px-2 flex items-center justify-between gap-1.5 rounded-md border border-paper-deep/40 bg-cloud text-[12px] text-ink-soft hover:border-bamboo/40 transition-colors cursor-pointer"
      >
        <span>{current?.label}</span>
        <svg
          width="10"
          height="10"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`text-ink-ghost transition-transform duration-150 ${open ? "rotate-180" : ""}`}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel}
            className="fixed z-[9999] rounded-lg border border-paper-deep/50 bg-cloud shadow-lg p-1"
            style={{ left: pos.left, top: pos.top, width: Math.max(pos.width, 96) }}
          >
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={option.value === value}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className={`w-full h-7 px-2 flex items-center justify-between rounded-md text-[12px] transition-colors cursor-pointer ${
                  option.value === value
                    ? "text-bamboo bg-bamboo-mist/60 font-medium"
                    : "text-ink-soft hover:bg-paper-warm"
                }`}
              >
                <span>{option.label}</span>
                {option.value === value && (
                  <svg
                    width="11"
                    height="11"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                )}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}

interface ToggleRowProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** WebDAV（坚果云）同步设置 */
function WebdavSettings() {
  const { t } = useTranslation();
  const [enabled, setEnabled] = useState(false);
  const [url, setUrl] = useState("");
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [remotePath, setRemotePath] = useState("/fastnote/fastnote.json");
  const [lastSync, setLastSync] = useState(0);
  const [autoSyncSecs, setAutoSyncSecs] = useState(300);
  const [busy, setBusy] = useState<"" | "test" | "sync">("");
  const [status, setStatus] = useState<string>("");

  const autoSyncOptions = useMemo<Array<{ value: string; label: string }>>(
    () => [
      { value: "0", label: t("settings.webdav.autoSyncOff", { defaultValue: "关闭" }) },
      { value: "300", label: t("settings.webdav.autoSync5m", { defaultValue: "5 分钟" }) },
      { value: "900", label: t("settings.webdav.autoSync15m", { defaultValue: "15 分钟" }) },
      { value: "1800", label: t("settings.webdav.autoSync30m", { defaultValue: "30 分钟" }) },
      { value: "3600", label: t("settings.webdav.autoSync60m", { defaultValue: "60 分钟" }) },
    ],
    [t],
  );

  const load = useCallback(async () => {
    try {
      const cfg = await webdavGetConfig();
      setEnabled(cfg.enabled);
      setUrl(cfg.url);
      setUser(cfg.user);
      setRemotePath(cfg.remotePath || "/fastnote/fastnote.json");
      setLastSync(cfg.lastSync);
      setAutoSyncSecs(cfg.autoSyncSecs ?? 300);
    } catch (error) {
      setStatus(String(error));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = useCallback(async () => {
    const cfg: Parameters<typeof webdavSetConfig>[0] = { enabled };
    if (url) cfg.url = url;
    if (user) cfg.user = user;
    if (remotePath) cfg.remotePath = remotePath;
    cfg.autoSyncSecs = autoSyncSecs;
    // 仅当用户输入了密码才更新（留空表示保留已保存密码）
    if (pass) cfg.pass = pass;
    await webdavSetConfig(cfg);
    setPass("");
    await load();
  }, [enabled, url, user, remotePath, pass, autoSyncSecs, load]);

  const onToggle = async (value: boolean) => {
    setEnabled(value);
    const cfg: Parameters<typeof webdavSetConfig>[0] = { enabled: value };
    if (url) cfg.url = url;
    if (user) cfg.user = user;
    if (remotePath) cfg.remotePath = remotePath;
    cfg.autoSyncSecs = autoSyncSecs;
    if (pass) cfg.pass = pass;
    try {
      await webdavSetConfig(cfg);
      setPass("");
      void load();
    } catch (error) {
      setStatus(String(error));
    }
  };

  const onTest = async () => {
    setBusy("test");
    setStatus(t("settings.webdav.testing", { defaultValue: "连接测试中…" }));
    try {
      await save();
      const msg = await webdavTest({ url, user, pass, remotePath });
      setStatus(msg);
    } catch (error) {
      setStatus(
        t("settings.webdav.statusError", {
          defaultValue: "同步失败：{{msg}}",
          msg: String(error),
        }),
      );
    } finally {
      setBusy("");
    }
  };

  const onSync = async () => {
    setBusy("sync");
    setStatus(t("settings.webdav.syncing", { defaultValue: "同步中…" }));
    try {
      await save();
      const msg = await webdavSyncNow({ url, user, pass, remotePath });
      setStatus(msg);
      void load();
    } catch (error) {
      setStatus(
        t("settings.webdav.statusError", {
          defaultValue: "同步失败：{{msg}}",
          msg: String(error),
        }),
      );
    } finally {
      setBusy("");
    }
  };

  const onRestore = async () => {
    if (
      !window.confirm(
        t("settings.webdav.restoreConfirm", {
          defaultValue: "将从云端下载并覆盖本机所有笔记，此操作不可撤销，确定继续？",
        }),
      )
    ) {
      return;
    }
    setBusy("sync");
    setStatus(t("settings.webdav.syncing", { defaultValue: "同步中…" }));
    try {
      await save();
      const msg = await webdavRestore({ url, user, pass, remotePath });
      setStatus(msg);
      void load();
    } catch (error) {
      setStatus(
        t("settings.webdav.statusError", {
          defaultValue: "同步失败：{{msg}}",
          msg: String(error),
        }),
      );
    } finally {
      setBusy("");
    }
  };

  const formatSyncTime = (ts: number): string => {
    if (!ts) return t("settings.webdav.never", { defaultValue: "从未同步" });
    const d = new Date(ts);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const inputClass =
    "w-full h-7 px-2.5 rounded-lg bg-paper-warm/70 border border-paper-deep/40 text-[11px] font-mono text-ink-faint truncate";
  const actionBtnClass =
    "h-7 px-3 rounded-lg border border-paper-deep/45 text-[11px] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed";

  return (
    <section className="space-y-1">
      <label className="block text-[12px] font-medium font-body text-ink-faint">
        {t("settings.webdav.label", { defaultValue: "WebDAV 同步（坚果云）" })}
      </label>

      <ToggleRow
        label={t("settings.webdav.enable", { defaultValue: "启用 WebDAV 同步" })}
        checked={enabled}
        onChange={(value) => void onToggle(value)}
      />

      <div className={`space-y-2 ${enabled ? "" : "opacity-50 pointer-events-none"}`}>
        <label className="block text-[10px] font-body text-ink-ghost">
          {t("settings.webdav.server", { defaultValue: "服务器地址" })}
        </label>
        <input
          type="text"
          className={inputClass}
          placeholder="https://dav.jianguoyun.com/dav/"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />

        <label className="block text-[10px] font-body text-ink-ghost">
          {t("settings.webdav.user", { defaultValue: "账号" })}
        </label>
        <input
          type="text"
          className={inputClass}
          value={user}
          onChange={(e) => setUser(e.target.value)}
        />

        <label className="block text-[10px] font-body text-ink-ghost">
          {t("settings.webdav.pass", { defaultValue: "应用密码" })}
        </label>
        <input
          type="password"
          autoComplete="new-password"
          className={inputClass}
          value={pass}
          onChange={(e) => setPass(e.target.value)}
        />

        <label className="block text-[10px] font-body text-ink-ghost">
          {t("settings.webdav.remotePath", { defaultValue: "远端文件路径" })}
        </label>
        <input
          type="text"
          className={inputClass}
          value={remotePath}
          onChange={(e) => setRemotePath(e.target.value)}
        />

        <div className="flex items-center justify-between h-7 rounded-lg px-2 bg-paper-warm/45 border border-paper-deep/25">
          <span className="text-[12px] text-ink-soft">
            {t("settings.webdav.autoSync", { defaultValue: "定时同步" })}
          </span>
          <SettingsSelect
            ariaLabel={t("settings.webdav.autoSync", { defaultValue: "定时同步" })}
            options={autoSyncOptions}
            value={String(autoSyncSecs)}
            onChange={(value) => {
              const secs = Number(value);
              setAutoSyncSecs(secs);
              void webdavSetConfig({ autoSyncSecs: secs }).catch((error) =>
                setStatus(String(error)),
              );
            }}
          />
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void onTest()}
            disabled={busy !== "" || !url || !user}
            className={`${actionBtnClass} flex-1 text-ink-faint hover:text-bamboo hover:bg-bamboo-mist/50`}
          >
            {t("settings.webdav.test", { defaultValue: "测试连接" })}
          </button>
          <button
            type="button"
            onClick={() => void onSync()}
            disabled={busy !== "" || !enabled}
            className={`${actionBtnClass} flex-1 text-cloud bg-bamboo hover:bg-bamboo-light`}
          >
            {t("settings.webdav.syncNow", { defaultValue: "立即同步" })}
          </button>
        </div>

        <button
          type="button"
          onClick={() => void onRestore()}
          disabled={busy !== "" || !enabled}
          className={`${actionBtnClass} w-full text-red-400 hover:bg-red-400/10`}
        >
          {t("settings.webdav.restore", { defaultValue: "从云端恢复" })}
        </button>

        <p className="text-[10px] leading-relaxed text-ink-ghost">
          {t("settings.webdav.lastSync", { defaultValue: "上次同步：" })}
          {formatSyncTime(lastSync)}
        </p>
        {status ? <p className="text-[10px] leading-relaxed text-ink-soft">{status}</p> : null}
      </div>
    </section>
  );
}

interface ColorRowProps {
  label: string;
  /// 空字符串表示跟随主题默认
  value?: string;
  onChange: (value: string) => void;
}

/// 色块按钮（展开状态由行组件管理）
function ColorSwatchButton({
  color,
  open,
  onToggle,
  title,
}: {
  color: string;
  open: boolean;
  onToggle: () => void;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      style={{ backgroundColor: color }}
      className={`w-7 h-5 rounded-md border cursor-pointer shrink-0 ${
        open ? "border-bamboo/60 ring-1 ring-bamboo/30" : "border-paper-deep/40"
      }`}
      title={title}
    />
  );
}

/// 内嵌取色器（react-colorful，纯 DOM 渲染）——随文档流展开在行下方。
/// 不用原生 <input type="color">：WebView2 在透明窗口上弹出式控件不可见；
/// 也不用浮层：设置页滚动容器/面板的 overflow 会裁剪浮层。
/// 面板内保留颜色编码输入框（HexColorInput），可手动输入/粘贴 #RRGGBB。
function InlineHexPicker({ color, onChange }: { color: string; onChange: (value: string) => void }) {
  return (
    <div className="flex justify-end mt-2">
      <div className="space-y-2 p-3 rounded-xl bg-cloud border border-paper-deep/50 shadow-lg">
        <HexColorPicker color={color} onChange={onChange} />
        <HexColorInput
          color={color}
          onChange={onChange}
          prefixed
          spellCheck={false}
          placeholder="#faf7ef"
          className="w-full h-7 px-2 rounded-md bg-paper-warm/70 border border-paper-deep/40 text-[12px] font-mono text-ink-soft outline-none focus:border-bamboo/40"
        />
      </div>
    </div>
  );
}

function ColorRow({ label, value, onChange }: ColorRowProps) {
  const { t } = useTranslation();
  const [pickerOpen, setPickerOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const colorValue = normalizeHexColor(value);

  useEffect(() => {
    if (!pickerOpen) return;
    const handleMouseDown = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handleMouseDown);
    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, [pickerOpen]);

  return (
    <div ref={wrapRef}>
      <div className="flex items-center gap-2 h-7 rounded-lg px-2 bg-paper-warm/45 border border-paper-deep/25">
        <span className="w-20 shrink-0 truncate text-[12px] text-ink-soft">{label}</span>
        <ColorSwatchButton
          color={colorValue || "#ffffff"}
          open={pickerOpen}
          onToggle={() => setPickerOpen((open) => !open)}
          title={label}
        />
        <input
          type="text"
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value)}
          placeholder="#faf7ef"
          spellCheck={false}
          className="min-w-0 flex-1 h-6 px-2 rounded-md bg-paper-warm/70 border border-paper-deep/40 text-[12px] font-mono text-ink-soft outline-none focus:border-bamboo/40"
        />
        <button
          type="button"
          onClick={() => {
            onChange("");
            setPickerOpen(false);
          }}
          disabled={!value}
          className="h-6 px-2 rounded-md border border-paper-deep/45 text-[11px] leading-none text-ink-faint hover:text-bamboo hover:bg-bamboo-mist/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title={t("common.reset", { defaultValue: "恢复默认" })}
        >
          {t("common.default", { defaultValue: "默认" })}
        </button>
      </div>
      {pickerOpen && <InlineHexPicker color={colorValue || "#ffffff"} onChange={onChange} />}
    </div>
  );
}

function ToggleRow({ label, checked, onChange }: ToggleRowProps) {
  return (
    // relative:让 sr-only 隐藏 checkbox 以本行为定位基准。否则它会脱离行、
    // 漂浮到侧栏 wrapper 上,点击行时浏览器为聚焦它而滚动/重绘异常,
    // 造成设置页跳动与底部大片白屏。
    <label className="relative flex items-center justify-between h-7 rounded-lg px-2 bg-paper-warm/45 border border-paper-deep/25 cursor-pointer">
      <span className="text-[12px] text-ink-soft">{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="sr-only"
      />
      <div
        className={`relative w-7 h-4 rounded-full transition-colors duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          checked ? "bg-bamboo" : "bg-paper-deep/50"
        }`}
      >
        <div
          className={`absolute top-[2px] left-[2px] w-3 h-3 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.15)] transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            checked ? "translate-x-3" : "translate-x-0"
          }`}
        />
      </div>
    </label>
  );
}

interface RangeRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}

function RangeRow({ label, value, min, max, step, format, onChange }: RangeRowProps) {
  return (
    <div className="flex items-center gap-2.5 h-7 rounded-lg px-2 bg-paper-warm/45 border border-paper-deep/25">
      <span className="w-9 text-[11px] text-ink-faint">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="flex-1 h-1 accent-bamboo cursor-pointer appearance-none bg-transparent [&::-webkit-slider-runnable-track]:h-[3px] [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-paper-deep/50 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-bamboo [&::-webkit-slider-thumb]:-mt-[4.5px] [&::-webkit-slider-thumb]:shadow-[0_1px_3px_rgba(0,0,0,0.15)]"
      />
      <span className="w-10 text-right text-[11px] font-mono text-ink-soft tabular-nums">
        {format(value)}
      </span>
    </div>
  );
}

interface ShortcutRecorderProps {
  value: string;
  onChange: (value: string) => void;
}

type ShortcutMsg = { key: string; params?: Record<string, string> } | { raw: string };

function ShortcutRecorder({ value, onChange }: ShortcutRecorderProps) {
  const { t } = useTranslation();
  const [checkState, setCheckState] = useState<"idle" | "checking" | "ok" | "warning" | "error">(
    "idle",
  );
  const [checkMsg, setCheckMsg] = useState<ShortcutMsg>({
    // 默认不显示任何描述文字
    raw: "",
  });
  const shortcutCheckRequestId = useRef(0);
  const isMounted = useRef(true);
  const platform = shortcutPlatform();

  const resolveMsg = (msg: ShortcutMsg): string =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    "raw" in msg ? msg.raw : (t as any)(msg.key, msg.params);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      shortcutCheckRequestId.current += 1;
    };
  }, []);

  const isCurrentShortcutCheck = (requestId: number) =>
    isMounted.current && requestId === shortcutCheckRequestId.current;

  const invalidateShortcutChecks = () => {
    shortcutCheckRequestId.current += 1;
  };

  const markShortcutCleared = () => {
    invalidateShortcutChecks();
    setCheckState("idle");
    setCheckMsg({ key: "settings.shortcut.cleared" });
  };

  const runShortcutCheck = async (shortcut: string, saveWhenAvailable: boolean) => {
    // 未设置是合法状态，不需要调用后端做冲突检测。
    if (!shortcut) {
      markShortcutCleared();
      return;
    }

    const requestId = shortcutCheckRequestId.current + 1;
    shortcutCheckRequestId.current = requestId;
    setCheckState("checking");
    setCheckMsg({ key: "settings.shortcut.checking" });
    try {
      const result = await checkGlobalShortcut(shortcut);
      if (!isCurrentShortcutCheck(requestId)) return;
      const conflictMsg: ShortcutMsg = {
        key: `settings.shortcut.conflict.${result.conflictType}`,
        params: { shortcut },
      };
      if (result.available) {
        setCheckState("ok");
        setCheckMsg(conflictMsg);
        if (saveWhenAvailable) {
          onChange(shortcut);
        }
      } else {
        setCheckState("warning");
        setCheckMsg(conflictMsg);
      }
    } catch (error) {
      if (!isCurrentShortcutCheck(requestId)) return;
      setCheckState("error");
      setCheckMsg(
        error instanceof Error ? { raw: error.message } : { key: "settings.shortcut.checkFailed" },
      );
    }
  };

  const recorder = useShortcutRecorder({
    onRecord: (shortcut) => {
      if (shortcut === "") {
        onChange("");
        markShortcutCleared();
      } else if (isValidGlobalShortcut(shortcut)) {
        const configString = hotkeyToConfigString(shortcut, platform);
        void runShortcutCheck(configString, true);
      } else {
        invalidateShortcutChecks();
        setCheckState("warning");
        setCheckMsg({ key: "settings.shortcut.needsModifier" });
      }
    },
  });
  const containerRef = useRef<HTMLDivElement>(null);

  const clearShortcut = () => {
    // 显式清除会保存为空值，后端据此注销旧的全局快捷键绑定。
    recorder.cancelRecording();
    onChange("");
    markShortcutCleared();
  };

  useEffect(() => {
    if (!recorder.isRecording) return;
    const handleClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        recorder.cancelRecording();
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [recorder.isRecording, recorder.cancelRecording]);

  const liveDisplay =
    recorder.isRecording && recorder.heldKeys.length > 0
      ? formatHeldKeys(recorder.heldKeys, platform)
      : null;
  const statusClass =
    checkState === "ok"
      ? "text-bamboo"
      : checkState === "warning" || checkState === "error"
        ? "text-red-400"
        : "text-ink-ghost";
  const isChecking = checkState === "checking";

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => recorder.startRecording()}
          className={`min-w-0 flex-1 h-7 px-2.5 rounded-lg border text-[12px] flex items-center gap-2 cursor-pointer transition-colors ${
            recorder.isRecording
              ? "bg-bamboo-mist/40 border-bamboo"
              : "bg-paper-warm/70 border-paper-deep/40 hover:border-paper-deep/60"
          }`}
        >
          {recorder.isRecording ? (
            <>
              <span className="flex-1 min-w-0 text-left text-bamboo truncate">
                {liveDisplay ||
                  t("settings.shortcut.pressHint", {
                    defaultValue: "按下快捷键；按 Delete 清空。",
                  })}
              </span>
              <span className="text-[10px] text-ink-faint shrink-0">
                {t("settings.shortcut.cancelHint", { defaultValue: "Esc 取消" })}
              </span>
            </>
          ) : (
            <>
              <span
                className={`flex-1 min-w-0 text-left truncate ${
                  value ? "text-ink-soft" : "text-ink-ghost"
                }`}
              >
                {value || t("settings.shortcut.notSet", { defaultValue: "未设置" })}
              </span>
              <span className="text-[10px] text-ink-ghost shrink-0">
                {t("settings.shortcut.clickToRecord", { defaultValue: "点击录制" })}
              </span>
            </>
          )}
        </button>
        <button
          type="button"
          disabled={!value || recorder.isRecording}
          onClick={clearShortcut}
          aria-label={t("settings.shortcut.clear", { defaultValue: "清除" })}
          title={t("settings.shortcut.clear", { defaultValue: "清除" })}
          className="w-7 h-7 rounded-lg border border-paper-deep/45 text-[14px] leading-none text-ink-faint hover:text-red-400 hover:bg-paper-warm/70 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          ×
        </button>
        <button
          type="button"
          disabled={!value || isChecking || recorder.isRecording}
          onClick={() => void runShortcutCheck(value, false)}
          className="h-7 px-3 rounded-lg border border-paper-deep/45 text-[11px] text-ink-faint hover:text-bamboo hover:bg-bamboo-mist/50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          {isChecking
            ? t("settings.shortcut.checkingShort", { defaultValue: "检测中" })
            : t("settings.shortcut.check", { defaultValue: "检测" })}
        </button>
      </div>
      <p className={`min-h-4 text-[11px] ${statusClass}`}>{resolveMsg(checkMsg)}</p>
    </div>
  );
}
