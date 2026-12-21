export const LANG_STORAGE_KEY = 'codebase-city:lang';
export const DEFAULT_LANG = 'en';

export function normalizeLang(lang) {
  return lang === 'zh' ? 'zh' : 'en';
}

export function loadSavedLang() {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'zh') {
      return saved;
    }
  } catch {
    // Opaque iframe origins or disabled storage: gracefully stay in memory
  }
  return DEFAULT_LANG;
}

export function saveLang(lang) {
  const normalized = normalizeLang(lang);
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage write errors in sandboxed/opaque-origin iframes
  }
  return normalized;
}

export const MESSAGES = {
  en: {
    docTitle: 'Codebase City 3D',
    brandFallback: 'Codebase City 3D',
    pathPlaceholder: 'Project path, e.g. D:\\Mycode\\flowmate',
    scanBtn: 'Scan',
    searchPlaceholder: 'Search file / ext...',
    btnReset: 'Reset',
    tipReset: 'Smoothly reset camera',
    btnTop: 'Top',
    tipTop: 'Top-down overview',
    btnOrbit: 'Orbit',
    tipOrbit: 'Toggle auto orbit',
    btnHeat: 'Heat',
    tipHeat: 'Toggle Git activity & complexity heatmap',
    btnBloom: 'Bloom',
    tipBloom: 'Toggle bloom post-processing',
    btnTheme: 'Theme',
    tipThemeToLight: 'Switch to Day mode',
    tipThemeToDark: 'Switch to Night mode',
    btnSnap: 'Snap',
    tipSnap: 'Export PNG snapshot',
    settingsTitle: 'Settings',
    settingsBtnTip: 'Settings',
    settingsLanguage: 'Language',
    legendAll: 'All',
    legendTs: 'TS',
    legendJs: 'JS',
    legendPy: 'Python',
    legendWeb: 'Web',
    legendData: 'Data',
    legendDoc: 'Doc',
    legendHint: 'Click to select · Double-click to fly',
    heatLow: 'Low',
    heatHigh: 'High churn / complexity',
    btnCloseTip: 'Close',
    metricLines: 'Lines',
    metricSize: 'Size',
    metricCommits: 'Commits',
    metricIO: 'Out / In',
    inspDepsTitle: 'Dependencies',
    depKeyImports: 'Imports',
    depKeyUsedBy: 'Used by',
    inspNoDeps: 'No static imports or dependents',
    inspCodeTitle: 'Code Preview',
    codeLoading: 'Loading preview...',
    codeEmpty: '(empty file)',
    btnFocus: 'Focus',
    btnOpenFile: 'Open File',
    btnAskAi: 'Ask AI',
    askAiSending: 'Sending...',
    askAiRejected: 'Rejected',
    askAiSent: 'Sent ✓',
    askAiUnsupported: 'Unsupported',
    statusBuilding: 'Building 3D Codebase City...',
    statusEmptyCity: 'No supported code files found in this directory.',
    archetypes: {
      landmark: 'Landmark Tower',
      tower: 'Office Tower',
      studio: 'Glass Studio',
      datacenter: 'Data Center',
      pavilion: 'Doc Pavilion',
      default: 'Building',
    },
    formatFiles: (n) => `${n} ${n === 1 ? 'file' : 'files'}`,
    formatDistricts: (n) => `${n} ${n === 1 ? 'district' : 'districts'}`,
    formatLines: (n) => `${n.toLocaleString()} ${n === 1 ? 'line' : 'lines'}`,
    formatEdges: (n) => `${n} ${n === 1 ? 'edge' : 'edges'}`,
    formatDistrictName: (name) => name,
    formatDistrictSignStats: (fileCount, totalLines) =>
      `${fileCount} ${fileCount === 1 ? 'file' : 'files'}  ·  ${totalLines.toLocaleString()} ${totalLines === 1 ? 'line' : 'lines'}`,
    formatTooltipDistrict: (name) => `District: ${name}`,
    formatTooltipMetrics: (lines, kb, commits) =>
      `${lines} ${lines === 1 ? 'line' : 'lines'} · ${kb} KB${commits ? ` · ${commits} ${commits === 1 ? 'commit' : 'commits'}` : ''}`,
    formatTooltipDeps: (outDeg, inDeg) => `Deps: →${outDeg} · ←${inDeg}`,
    formatDepChipTitle: (isOut, targetId) => (isOut ? `Imports ${targetId}` : `Imported by ${targetId}`),
    formatCodeFailed: (err) => `Preview failed: ${err}`,
    formatScanning: (target) => `Scanning ${target} ...`,
    formatScanFailed: (err) => `Scan failed: ${err}`,
    formatInitFailed: (err) => `Initialization failed: ${err}`,
    formatAskAiPrompt: (b, archLabel) =>
      `Analyze \`${b.id}\` from Codebase City 3D (${archLabel}, ${b.lines} lines, ${b.outDegree || 0} outgoing imports, ${b.inDegree || 0} incoming dependents): explain its core responsibilities, coupling risks, and refactoring opportunities.`,
  },
  zh: {
    docTitle: '代码城市 3D',
    brandFallback: '代码城市 3D',
    pathPlaceholder: '项目路径，例如 D:\\Mycode\\flowmate',
    scanBtn: '扫描',
    searchPlaceholder: '搜索文件 / 扩展名...',
    btnReset: '重置',
    tipReset: '平滑重置视角',
    btnTop: '俯视',
    tipTop: '俯视全景',
    btnOrbit: '环绕',
    tipOrbit: '切换自动环绕',
    btnHeat: '热力',
    tipHeat: '切换 Git 活跃度与复杂度热力图',
    btnBloom: '泛光',
    tipBloom: '切换泛光后处理效果',
    btnTheme: '主题',
    tipThemeToLight: '切换至日间模式',
    tipThemeToDark: '切换至夜间模式',
    btnSnap: '截图',
    tipSnap: '导出 PNG 快照',
    settingsTitle: '设置',
    settingsBtnTip: '设置',
    settingsLanguage: '界面语言',
    legendAll: '全部',
    legendTs: 'TS',
    legendJs: 'JS',
    legendPy: 'Python',
    legendWeb: '前端',
    legendData: '数据',
    legendDoc: '文档',
    legendHint: '单击选中 · 双击飞近',
    heatLow: '低',
    heatHigh: '高变更 / 高复杂度',
    btnCloseTip: '关闭',
    metricLines: '行数',
    metricSize: '大小',
    metricCommits: '提交数',
    metricIO: '引用 / 被引',
    inspDepsTitle: '依赖关系',
    depKeyImports: '引用',
    depKeyUsedBy: '被引用',
    inspNoDeps: '无静态引用或被引用关系',
    inspCodeTitle: '代码预览',
    codeLoading: '正在加载代码预览...',
    codeEmpty: '（空文件）',
    btnFocus: '聚焦',
    btnOpenFile: '打开文件',
    btnAskAi: '问 AI',
    askAiSending: '发送中...',
    askAiRejected: '已拒绝',
    askAiSent: '已发送 ✓',
    askAiUnsupported: '不支持',
    statusBuilding: '正在构建 3D 代码城市...',
    statusEmptyCity: '该目录下未找到受支持的代码文件。',
    archetypes: {
      landmark: '核心地标',
      tower: '办公高楼',
      studio: '玻璃工坊',
      datacenter: '数据中心',
      pavilion: '文档展馆',
      default: '建筑',
    },
    formatFiles: (n) => `${n} 个文件`,
    formatDistricts: (n) => `${n} 个街区`,
    formatLines: (n) => `${n.toLocaleString()} 行代码`,
    formatEdges: (n) => `${n} 条依赖`,
    formatDistrictName: (name) => (name === '(root)' ? '（根目录）' : name),
    formatDistrictSignStats: (fileCount, totalLines) =>
      `${fileCount} 个文件  ·  ${totalLines.toLocaleString()} 行代码`,
    formatTooltipDistrict: (name) => `街区：${name}`,
    formatTooltipMetrics: (lines, kb, commits) =>
      `${lines} 行 · ${kb} KB${commits ? ` · ${commits} 次提交` : ''}`,
    formatTooltipDeps: (outDeg, inDeg) => `依赖：→${outDeg} · ←${inDeg}`,
    formatDepChipTitle: (isOut, targetId) => (isOut ? `引用 ${targetId}` : `被 ${targetId} 引用`),
    formatCodeFailed: (err) => `预览加载失败：${err}`,
    formatScanning: (target) => `正在扫描 ${target} ...`,
    formatScanFailed: (err) => `扫描失败：${err}`,
    formatInitFailed: (err) => `初始化失败：${err}`,
    formatAskAiPrompt: (b, archLabel) =>
      `请分析来自代码城市 3D 的文件 \`${b.id}\`（${archLabel}，共 ${b.lines} 行，引用 ${b.outDegree || 0} 个模块，被 ${b.inDegree || 0} 个模块引用）：说明其核心职责、耦合风险及重构建议。`,
  },
};

export function getMessages(lang) {
  return MESSAGES[normalizeLang(lang)];
}

export function getArchetypeLabel(archetype, lang) {
  const dict = getMessages(lang).archetypes;
  return dict[archetype] || dict.default;
}
