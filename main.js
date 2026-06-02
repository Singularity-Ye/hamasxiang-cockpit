const { Plugin, ItemView, WorkspaceLeaf, Setting, PluginSettingTab } = require('obsidian');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const VIEW_TYPE_HAMASXIANG = "hamasxiang-console-view";

const DEFAULT_SETTINGS = {
    pythonPath: 'python',
    scriptPath: 'd:\\Yhx06\\Documents\\仙术工坊——项目集\\hamaxiang-system\\autocli.py',
    workDir: 'd:\\Yhx06\\Documents\\仙术工坊——项目集\\个人博客网站-松果阁\\personal-blog',
    workerUrl: 'https://mail.oblogsidian.fun/inbox',
    vaultPath: 'C:\\Users\\Yhx06\\Documents\\Obsidian Vault',
    theme: 'dark'
};

class HamasxiangConsolePlugin extends Plugin {
    async onload() {
        await this.loadSettings();

        this.registerView(
            VIEW_TYPE_HAMASXIANG,
            (leaf) => new HamasxiangConsoleView(leaf, this)
        );

        this.addRibbonIcon('terminal', '蛤蟆祥指挥中心', () => {
            this.activateView();
        });

        this.addCommand({
            id: 'open-hamasxiang-console',
            name: '打开蛤蟆祥指挥中心',
            callback: () => {
                this.activateView();
            }
        });

        this.addSettingTab(new HamasxiangConsoleSettingTab(this.app, this));
    }

    async onunload() {
        this.app.workspace.detachLeavesOfType(VIEW_TYPE_HAMASXIANG);
    }

    async loadSettings() {
        this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    }

    async saveSettings() {
        await this.saveData(this.settings);
        const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_HAMASXIANG);
        for (let leaf of leaves) {
            if (leaf.view instanceof HamasxiangConsoleView) {
                leaf.view.refreshStats();
            }
        }
    }

    async activateView() {
        const { workspace } = this.app;
        let leaf = null;
        const leaves = workspace.getLeavesOfType(VIEW_TYPE_HAMASXIANG);
        
        if (leaves.length > 0) {
            leaf = leaves[0];
        } else {
            leaf = workspace.getLeaf('tab');
            await leaf.setViewState({
                type: VIEW_TYPE_HAMASXIANG,
                active: true,
            });
        }
        workspace.revealLeaf(leaf);
    }
}

class HamasxiangConsoleView extends ItemView {
    constructor(leaf, plugin) {
        super(leaf);
        this.plugin = plugin;
        this.runningProcess = null;
        this.previewProcess = null;
    }

    getViewType() {
        return VIEW_TYPE_HAMASXIANG;
    }

    getDisplayText() {
        return "蛤蟆祥指挥中心";
    }

    getIcon() {
        return "terminal";
    }

    readFrontmatterSync(filePath) {
        try {
            const fd = fs.openSync(filePath, 'r');
            const buffer = Buffer.alloc(400);
            const bytesRead = fs.readSync(fd, buffer, 0, 400, 0);
            fs.closeSync(fd);
            const text = buffer.toString('utf8', 0, bytesRead);
            
            const fmMatch = text.match(/^---\r?\n([\s\S]+?)\r?\n---/);
            if (!fmMatch) return {};
            
            const fmText = fmMatch[1];
            const lines = fmText.split('\n');
            const fm = {};
            for (let line of lines) {
                const colonIdx = line.indexOf(':');
                if (colonIdx > 0) {
                    const key = line.substring(0, colonIdx).trim();
                    let val = line.substring(colonIdx + 1).trim();
                    if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
                    if (val.startsWith("'") && val.endsWith("'")) val = val.slice(1, -1);
                    fm[key] = val;
                }
            }
            return fm;
        } catch (e) {
            return {};
        }
    }

    async onOpen() {
        const container = this.containerEl.children[1];
        container.empty();
        container.addClass("hamasxiang-console-container");

        // Star background decoration
        container.createEl("div", { cls: "hamas-stars-bg" });

        // 1. Header
        const header = container.createEl("div", { cls: "hamas-header" });
        const titleArea = header.createEl("div", { cls: "hamas-title-area" });
        titleArea.createEl("div", { cls: "hamas-eyebrow", text: "AETHERIC CONDUIT COCKPIT" });
        titleArea.createEl("h2", { text: "🐸 蛤蟆祥指挥中心" });
        titleArea.createEl("p", { cls: "hamas-subtitle", text: "修仙法宝 · 炼丹知识库自动同步控制台" });

        // Day/Night Theme Toggler
        const toggleWrapper = header.createEl("div", { cls: "theme-toggle-wrapper" });
        const toggleLabel = toggleWrapper.createEl("span", { cls: "toggle-label", text: "推演 · 幽夜" });
        const toggleBtn = toggleWrapper.createEl("div", { cls: "theme-toggle" });
        toggleBtn.createEl("div", { cls: "toggle-knob" });
        const decLayer = toggleBtn.createEl("div", { cls: "decoration-layer" });
        decLayer.createEl("span", { cls: "star star-1", text: "★" });
        decLayer.createEl("span", { cls: "star star-2", text: "★" });
        decLayer.createEl("span", { cls: "star star-3", text: "★" });
        
        // Initial theme setup
        const currentTheme = this.plugin.settings.theme || 'dark';
        if (currentTheme === 'light') {
            toggleBtn.addClass("is-light");
            container.addClass("theme-light");
            toggleLabel.setText("推演 · 晨曦");
        } else {
            container.addClass("theme-dark");
        }
        
        toggleBtn.addEventListener("click", async () => {
            if (toggleBtn.hasClass("is-light")) {
                toggleBtn.removeClass("is-light");
                container.removeClass("theme-light");
                container.addClass("theme-dark");
                toggleLabel.setText("推演 · 幽夜");
                this.plugin.settings.theme = 'dark';
            } else {
                toggleBtn.addClass("is-light");
                container.removeClass("theme-dark");
                container.addClass("theme-light");
                toggleLabel.setText("推演 · 晨曦");
                this.plugin.settings.theme = 'light';
            }
            await this.plugin.saveSettings();
        });

        // 2. KPI Status Bar
        const statusBar = container.createEl("div", { cls: "hamas-status-bar" });
        
        // Create 6 blocks
        const createKPI = (icon, label) => {
            const block = statusBar.createEl("div", { cls: "kpi-block" });
            const topRow = block.createEl("div", { cls: "kpi-top-row" });
            topRow.createEl("span", { cls: "kpi-icon", text: icon });
            topRow.createEl("span", { cls: "kpi-label", text: label });
            const value = block.createEl("span", { cls: "kpi-value", text: "..." });
            return value;
        };

        this.kpiValToday = createKPI("📜", "今日归流");
        this.kpiValRate = createKPI("🎯", "字幕成功率");
        this.kpiValAsr = createKPI("⚗️", "ASR 队列");
        this.kpiValLatency = createKPI("📡", "Worker 延迟");
        this.kpiValGit = createKPI("🔱", "Git 待备份");
        this.kpiValQuarantine = createKPI("🚨", "隔离残卷");

        // 3. Main Split Stage Layout
        const mainLayout = container.createEl("div", { cls: "hamas-main-layout" });
        
        // Left Column Pane
        const leftPane = mainLayout.createEl("div", { cls: "hamas-left-pane" });
        
        // Matrix Card
        const matrixCard = leftPane.createEl("div", { cls: "hamas-card matrix-card" });
        matrixCard.createEl("h3", { cls: "hamas-card-title", text: "⚡ 仙术指令矩阵" });
        
        const matrixGrid = matrixCard.createEl("div", { cls: "matrix-buttons-grid" });
        this.btnSync = matrixGrid.createEl("button", { cls: "hamas-btn-primary matrix-btn", text: "🔄 同步收件箱" });
        this.btnSync.addEventListener("click", () => this.runSync());
        
        this.btnRepair = matrixGrid.createEl("button", { cls: "hamas-btn-primary matrix-btn", text: "🛠️ 自动修复" });
        this.btnRepair.addEventListener("click", () => this.runRepair());
        
        this.btnQuarantine = matrixGrid.createEl("button", { cls: "hamas-btn-primary matrix-btn", text: "🧪 淬炼隔离" });
        this.btnQuarantine.addEventListener("click", () => this.runQuarantine());
        
        this.btnRestore = matrixGrid.createEl("button", { cls: "hamas-btn-primary matrix-btn", text: "🩹 还原残卷" });
        this.btnRestore.addEventListener("click", () => this.runRestore());
        
        this.btnGit = matrixGrid.createEl("button", { cls: "hamas-btn-primary matrix-btn", text: "🔱 同步 Git" });
        this.btnGit.addEventListener("click", () => this.runGitSync());
        
        this.btnPublish = matrixGrid.createEl("button", { cls: "hamas-btn-primary matrix-btn", text: "🏗️ 编译发布" });
        this.btnPublish.addEventListener("click", () => this.runPublish());
        
        this.btnPreview = matrixGrid.createEl("button", { cls: "hamas-btn-primary matrix-btn", text: "🌐 本地预览" });
        this.btnPreview.addEventListener("click", () => this.toggleLocalPreview());
        
        // Manual crawl input row inside matrix
        const grabRow = matrixCard.createEl("div", { cls: "matrix-grab-row" });
        this.grabInput = grabRow.createEl("input", { 
            cls: "hamas-input", 
            type: "text", 
            placeholder: "输入 B站/抖音/小红书/网页 URL" 
        });
        
        this.btnGrab = grabRow.createEl("button", { cls: "hamas-btn-primary matrix-btn btn-grab", text: "抓取" });
        this.btnGrab.addEventListener("click", () => this.runManualGrab(false));
        
        this.btnForceGrab = grabRow.createEl("button", { cls: "hamas-btn-primary matrix-btn btn-force-grab", text: "强制爬取" });
        this.btnForceGrab.addEventListener("click", () => this.runManualGrab(true));

        // Funnel Card (Ingestion Pipeline)
        const pipelineCard = leftPane.createEl("div", { cls: "hamas-card pipeline-card" });
        pipelineCard.createEl("h3", { cls: "hamas-card-title", text: "⚗️ 灵气归流管线" });
        const pipelineSteps = pipelineCard.createEl("div", { cls: "pipeline-steps" });
        
        const createStep = (clsName, icon, label) => {
            const step = pipelineSteps.createEl("div", { cls: `pipeline-step ${clsName}` });
            step.createEl("span", { cls: "step-icon", text: icon });
            const count = step.createEl("span", { cls: "step-count", text: "0" });
            step.createEl("span", { cls: "step-label", text: label });
            return count;
        };
        
        this.stepCountTotal = createStep("total", "📦", "全部归流");
        pipelineSteps.createEl("div", { cls: "pipeline-arrow", text: "➔" });
        this.stepCountFull = createStep("full", "✅", "完整字幕");
        pipelineSteps.createEl("div", { cls: "pipeline-arrow", text: "➔" });
        this.stepCountUnstable = createStep("unstable", "⚠️", "不稳定卷");
        pipelineSteps.createEl("div", { cls: "pipeline-arrow", text: "➔" });
        this.stepCountMetadata = createStep("metadata", "📁", "目录残卷");
        pipelineSteps.createEl("div", { cls: "pipeline-arrow", text: "➔" });
        this.stepCountAsr = createStep("asr", "⚗️", "ASR 兜底");

        // Row of analytics (Platform + Heatmap)
        const analyticsRow = leftPane.createEl("div", { style: "display: grid; grid-template-columns: 1fr 1fr; gap: 16px;" });
        
        // Sources Card
        const sourcesCard = analyticsRow.createEl("div", { cls: "hamas-card sources-card" });
        sourcesCard.createEl("h3", { cls: "hamas-card-title", text: "📊 归流平台分布" });
        this.sourcesBar = sourcesCard.createEl("div", { cls: "sources-bar-wrapper" });
        this.sourcesLegend = sourcesCard.createEl("ul", { cls: "sources-legend-list" });

        // Heatmap Card
        const heatmapCard = analyticsRow.createEl("div", { cls: "hamas-card heatmap-card" });
        heatmapCard.createEl("h3", { cls: "hamas-card-title", text: "📈 每日修行统计" });
        this.heatmapContainer = heatmapCard.createEl("div", { cls: "heatmap-container" });

        // Scrolls Vault Card
        const scrollsCard = leftPane.createEl("div", { cls: "hamas-card scrolls-vault-card" });
        scrollsCard.createEl("h3", { cls: "hamas-card-title", text: "📚 阁内藏品卷轴" });
        
        // Filter elements
        const filterBar = scrollsCard.createEl("div", { cls: "vault-filter-bar" });
        
        // Platform Filter Group
        const platGroup = filterBar.createEl("div", { cls: "filter-group filter-group-platform" });
        platGroup.createEl("span", { style: "font-size: 0.72rem; color: var(--text-muted); font-weight: bold; margin-right: 4px; display: flex; align-items: center;", text: "平台:" });
        
        const platFilters = [
            { id: "All", text: "全部" },
            { id: "B站", text: "B站" },
            { id: "抖音", text: "抖音" },
            { id: "小红书", text: "小红书" },
            { id: "Other", text: "其他" }
        ];
        platFilters.forEach(f => {
            const btn = platGroup.createEl("button", { cls: "filter-btn", text: f.text });
            btn.setAttribute("data-filter", f.id);
            if (f.id === "All") btn.addClass("active");
            btn.addEventListener("click", () => this.setPlatformFilter(f.id));
        });

        // Evidence Filter Group
        const evGroup = filterBar.createEl("div", { cls: "filter-group filter-group-evidence" });
        evGroup.createEl("span", { style: "font-size: 0.72rem; color: var(--text-muted); font-weight: bold; margin-right: 4px; display: flex; align-items: center;", text: "等级:" });
        
        const evFilters = [
            { id: "All", text: "全部" },
            { id: "subtitle_full", text: "完整" },
            { id: "subtitle_unstable", text: "不稳定" },
            { id: "toc_metadata", text: "仅目录" },
            { id: "asr_pending", text: "等ASR" }
        ];
        evFilters.forEach(f => {
            const btn = evGroup.createEl("button", { cls: "filter-btn", text: f.text });
            btn.setAttribute("data-filter", f.id);
            if (f.id === "All") btn.addClass("active");
            btn.addEventListener("click", () => this.setEvidenceFilter(f.id));
        });

        this.vaultScrollsList = scrollsCard.createEl("div", { cls: "vault-scrolls-list" });

        // Right Column Pane
        const rightPane = mainLayout.createEl("div", { cls: "hamas-right-pane" });
        
        // Tasks Queue Card
        const tasksCard = rightPane.createEl("div", { cls: "hamas-card tasks-card" });
        tasksCard.createEl("h3", { cls: "hamas-card-title", text: "🔮 当前法阵任务队列" });
        this.tasksContainer = tasksCard.createEl("div", { cls: "tasks-container" });
        
        // Initial tasks render
        this.taskQueue = { sync: "idle", repair: "idle", git: "idle", preview: "idle" };
        this.updateTasksUI();

        // Terminal Panel
        const logPanel = rightPane.createEl("div", { cls: "hamas-console-log-panel" });
        const logHeader = logPanel.createEl("div", { cls: "hamas-console-log-header" });
        
        const logTitle = logHeader.createEl("div", { cls: "hamas-console-log-title" });
        logTitle.createEl("span", { text: "📜 法术行纪 (实时运行日志)" });
        
        const clearBtn = logHeader.createEl("button", { cls: "hamas-btn-secondary", text: "清空日志" });
        clearBtn.addEventListener("click", () => this.clearLogs());

        this.logBody = logPanel.createEl("div", { cls: "hamas-console-log-body" });
        this.addLogLine("💡 蛤蟆仙宗指挥部控制台已开启，等待法阵调度...", "info");

        // Responsive Observer
        this.resizeObserver = new ResizeObserver((entries) => {
            for (let entry of entries) {
                const width = entry.contentRect.width;
                if (width < 680) {
                    container.addClass("is-narrow");
                    container.removeClass("is-wide");
                } else {
                    container.addClass("is-wide");
                    container.removeClass("is-narrow");
                }
            }
        });
        this.resizeObserver.observe(container);

        // State Filters init
        this.activePlatformFilter = "All";
        this.activeEvidenceFilter = "All";

        // Start Periodic Tasks
        this.checkWorkerStatus();
        this.refreshStats();
        this.checkGitStatus();
        
        this.pingTimer = setInterval(() => this.checkWorkerStatus(), 30000);
        this.statsTimer = setInterval(() => this.refreshStats(), 15000);
        this.gitTimer = setInterval(() => this.checkGitStatus(), 20000);
    }

    async onClose() {
        if (this.pingTimer) clearInterval(this.pingTimer);
        if (this.statsTimer) clearInterval(this.statsTimer);
        if (this.gitTimer) clearInterval(this.gitTimer);
        
        this.killProcess();
        
        if (this.previewProcess) {
            try {
                this.previewProcess.kill();
            } catch (e) {}
            this.previewProcess = null;
        }
        
        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
        }
    }

    clearLogs() {
        if (this.logBody) {
            this.logBody.empty();
            this.addLogLine("🧹 日志已清空。", "info");
        }
    }

    addLogLine(text, type = "normal") {
        if (!this.logBody) return;
        const line = this.logBody.createEl("div", { cls: `log-line ${type}`, text: text });
        this.logBody.scrollTop = this.logBody.scrollHeight;
    }

    async checkWorkerStatus() {
        const url = this.plugin.settings.workerUrl;
        try {
            const start = Date.now();
            const response = await fetch(url, { method: "GET", mode: "cors" });
            const rtt = Date.now() - start;
            
            if (response.ok || response.status === 401 || response.status === 403) {
                if (this.kpiValLatency) {
                    this.kpiValLatency.setText(`${rtt} ms`);
                    this.kpiValLatency.style.color = "#10b981";
                }
            } else {
                throw new Error(`Worker status ${response.status}`);
            }
        } catch (err) {
            if (this.kpiValLatency) {
                this.kpiValLatency.setText("阻断");
                this.kpiValLatency.style.color = "#ef4444";
            }
        }
    }

    async refreshStats() {
        const vault = this.plugin.settings.vaultPath;
        const inboxPath = path.join(vault, "00_松果池（收件箱）");
        const quarantinePath = path.join(vault, "00_残卷回收站");
        
        if (!fs.existsSync(inboxPath)) {
            return;
        }

        try {
            let totalNotes = 0;
            let todayNotes = 0;
            let biliCount = 0;
            let biliFullCount = 0;
            let asrPendingCount = 0;
            
            const evidenceCounts = {
                subtitle_full: 0,
                subtitle_unstable: 0,
                toc_metadata: 0,
                asr_pending: 0,
                asr_failed: 0
            };
            
            const platformCounts = {};
            const dateCounts = {};
            const todayStr = new Date().toISOString().slice(0, 10);
            const scrollsList = [];

            const scanDir = (dirPath, platName) => {
                if (!fs.existsSync(dirPath)) return;
                const items = fs.readdirSync(dirPath);
                for (let item of items) {
                    const fullPath = path.join(dirPath, item);
                    const stat = fs.statSync(fullPath);
                    if (stat.isDirectory()) {
                        scanDir(fullPath, platName || item);
                    } else if (item.endsWith(".md")) {
                        totalNotes++;
                        
                        let plat = platName || "Other";
                        if (plat.includes("B站") || plat.toLowerCase().includes("bili")) {
                            plat = "B站";
                        } else if (plat.includes("抖音") || plat.toLowerCase().includes("tiktok") || plat.toLowerCase().includes("douyin")) {
                            plat = "抖音";
                        } else if (plat.includes("小红书") || plat.toLowerCase().includes("redbook")) {
                            plat = "小红书";
                        } else if (plat === "00_松果池（收件箱）" || plat === "收件箱") {
                            plat = "Other";
                        }
                        
                        platformCounts[plat] = (platformCounts[plat] || 0) + 1;
                        if (plat === "B站") biliCount++;
                        
                        const fm = this.readFrontmatterSync(fullPath);
                        
                        let dateVal = fm["date"] || fm["创建时间"] || "";
                        if (!dateVal) {
                            const dateMatch = item.match(/^(\d{4}-\d{2}-\d{2})/);
                            if (dateMatch) dateVal = dateMatch[1];
                        }
                        if (!dateVal) {
                            dateVal = stat.mtime.toISOString().slice(0, 10);
                        }
                        
                        if (dateVal) {
                            dateCounts[dateVal] = (dateCounts[dateVal] || 0) + 1;
                            if (dateVal === todayStr) {
                                todayNotes++;
                            }
                        }
                        
                        const evidence = fm["证据等级"] || fm["evidence_level"] || "subtitle_full";
                        if (evidenceCounts.hasOwnProperty(evidence)) {
                            evidenceCounts[evidence]++;
                        }
                        if (plat === "B站" && evidence === "subtitle_full") {
                            biliFullCount++;
                        }
                        if (evidence === "asr_pending") {
                            asrPendingCount++;
                        }
                        
                        scrollsList.push({
                            title: item.replace(/\.md$/, ""),
                            filePath: fullPath,
                            platform: plat,
                            evidence: evidence,
                            date: dateVal,
                            mtime: stat.mtimeMs
                        });
                    }
                }
            };
            
            const inboxDirs = fs.readdirSync(inboxPath);
            for (let d of inboxDirs) {
                const fp = path.join(inboxPath, d);
                if (fs.statSync(fp).isDirectory()) {
                    scanDir(fp, d);
                } else if (d.endsWith(".md")) {
                    scanDir(inboxPath, null);
                    break;
                }
            }
            
            let quarantineCount = 0;
            const countQuarantine = (dirPath) => {
                if (!fs.existsSync(dirPath)) return;
                const items = fs.readdirSync(dirPath);
                for (let item of items) {
                    const fp = path.join(dirPath, item);
                    const stat = fs.statSync(fp);
                    if (stat.isDirectory()) {
                        countQuarantine(fp);
                    } else if (item.endsWith(".md")) {
                        quarantineCount++;
                    }
                }
            };
            countQuarantine(quarantinePath);
            
            this.statsData = {
                totalNotes,
                todayNotes,
                biliCount,
                biliFullCount,
                asrPendingCount,
                evidenceCounts,
                platformCounts,
                dateCounts,
                scrollsList,
                quarantineCount
            };
            
            this.updateKPIUI();
            this.updatePipelineUI();
            this.updateSourcesUI();
            this.updateHeatmapUI();
            this.applyScrollsFilter();
            
        } catch (err) {
            console.error("refreshStats error:", err);
        }
    }

    updateKPIUI() {
        if (!this.statsData) return;
        const { todayNotes, biliCount, biliFullCount, asrPendingCount, quarantineCount } = this.statsData;
        
        if (this.kpiValToday) this.kpiValToday.setText(`${todayNotes} 卷`);
        
        const rate = biliCount > 0 ? (biliFullCount / biliCount * 100).toFixed(0) + '%' : '100%';
        if (this.kpiValRate) this.kpiValRate.setText(rate);
        
        if (this.kpiValAsr) this.kpiValAsr.setText(`${asrPendingCount} 卷`);
        
        if (this.kpiValQuarantine) {
            this.kpiValQuarantine.setText(`${quarantineCount} 卷`);
            if (quarantineCount > 0) {
                this.kpiValQuarantine.style.color = "#ef4444";
            } else {
                this.kpiValQuarantine.style.color = "var(--text-accent)";
            }
        }
    }

    updatePipelineUI() {
        if (!this.statsData) return;
        const { totalNotes, evidenceCounts } = this.statsData;
        if (this.stepCountTotal) this.stepCountTotal.setText(String(totalNotes));
        if (this.stepCountFull) this.stepCountFull.setText(String(evidenceCounts.subtitle_full || 0));
        if (this.stepCountUnstable) this.stepCountUnstable.setText(String(evidenceCounts.subtitle_unstable || 0));
        if (this.stepCountMetadata) this.stepCountMetadata.setText(String(evidenceCounts.toc_metadata || 0));
        if (this.stepCountAsr) this.stepCountAsr.setText(String(evidenceCounts.asr_pending || 0));
    }

    updateSourcesUI() {
        if (!this.statsData) return;
        const { platformCounts, totalNotes } = this.statsData;
        
        const platforms = [
            { key: "B站", cls: "bilibili", name: "BiliBili" },
            { key: "抖音", cls: "douyin", name: "抖音" },
            { key: "小红书", cls: "xiaohongshu", name: "小红书" },
            { key: "Other", cls: "other", name: "其他" }
        ];
        
        this.sourcesBar.empty();
        this.sourcesLegend.empty();
        
        platforms.forEach(p => {
            const count = platformCounts[p.key] || 0;
            const pct = totalNotes > 0 ? (count / totalNotes * 100) : 0;
            
            if (pct > 0) {
                this.sourcesBar.createEl("div", {
                    cls: `sources-bar-segment ${p.cls}`,
                    style: `width: ${pct}%`
                });
            }
            
            const item = this.sourcesLegend.createEl("li", { cls: "sources-legend-item" });
            item.createEl("div", { cls: `sources-legend-color ${p.cls}` });
            item.createEl("span", { cls: "sources-legend-name", text: p.name });
            item.createEl("span", { cls: "sources-legend-val", text: `${count} 卷` });
        });
    }

    generateHeatmapSVG(dateCounts) {
        const cells = [];
        const cellWidth = 10;
        const cellHeight = 10;
        const spacing = 3;
        
        let svgContent = "";
        const todayTime = new Date();
        
        for (let i = 19; i >= 0; i--) {
            const d = new Date(todayTime.getTime() - i * 24 * 60 * 60 * 1000);
            const dateStr = d.toISOString().slice(0, 10);
            const count = dateCounts[dateStr] || 0;
            
            let level = 0;
            if (count > 0 && count <= 1) level = 1;
            else if (count > 1 && count <= 2) level = 2;
            else if (count > 2 && count <= 4) level = 3;
            else if (count > 4) level = 4;
            
            const x = (19 - i) * (cellWidth + spacing) + 15;
            const y = 5;
            
            svgContent += `<rect class="heatmap-cell level-${level}" x="${x}" y="${y}" width="${cellWidth}" height="${cellHeight}" rx="2" ry="2" data-date="${dateStr}" data-count="${count}"><title>${dateStr}: ${count} 卷手札</title></rect>`;
        }
        
        const firstDate = new Date(todayTime.getTime() - 19 * 24 * 60 * 60 * 1000).toISOString().slice(5, 10);
        const lastDate = todayTime.toISOString().slice(5, 10);
        
        const labelY = 24;
        svgContent += `<text class="heatmap-month-label" x="15" y="${labelY}">${firstDate}</text>`;
        svgContent += `<text class="heatmap-month-label" x="${20 * (cellWidth + spacing) - 15}" y="${labelY}">${lastDate}</text>`;
        
        return `<svg viewBox="0 0 280 30" class="heatmap-svg">${svgContent}</svg>`;
    }

    updateHeatmapUI() {
        if (!this.statsData) return;
        const { dateCounts } = this.statsData;
        if (this.heatmapContainer) {
            this.heatmapContainer.innerHTML = this.generateHeatmapSVG(dateCounts);
        }
    }

    setPlatformFilter(platform) {
        this.activePlatformFilter = platform;
        const group = this.containerEl.querySelector(".filter-group-platform");
        if (group) {
            const btns = group.querySelectorAll(".filter-btn");
            btns.forEach(btn => {
                if (btn.getAttribute("data-filter") === platform) {
                    btn.addClass("active");
                } else {
                    btn.removeClass("active");
                }
            });
        }
        this.applyScrollsFilter();
    }
    
    setEvidenceFilter(evidence) {
        this.activeEvidenceFilter = evidence;
        const group = this.containerEl.querySelector(".filter-group-evidence");
        if (group) {
            const btns = group.querySelectorAll(".filter-btn");
            btns.forEach(btn => {
                if (btn.getAttribute("data-filter") === evidence) {
                    btn.addClass("active");
                } else {
                    btn.removeClass("active");
                }
            });
        }
        this.applyScrollsFilter();
    }
    
    applyScrollsFilter() {
        if (!this.statsData || !this.statsData.scrollsList) return;
        let filtered = this.statsData.scrollsList;
        
        if (this.activePlatformFilter && this.activePlatformFilter !== "All") {
            filtered = filtered.filter(item => item.platform === this.activePlatformFilter);
        }
        
        if (this.activeEvidenceFilter && this.activeEvidenceFilter !== "All") {
            filtered = filtered.filter(item => item.evidence === this.activeEvidenceFilter);
        }
        
        filtered.sort((a, b) => b.mtime - a.mtime);
        const displayed = filtered.slice(0, 20);
        this.renderScrollsList(displayed);
    }

    renderScrollsList(items) {
        if (!this.vaultScrollsList) return;
        this.vaultScrollsList.empty();
        
        if (items.length === 0) {
            this.vaultScrollsList.createEl("div", {
                style: "text-align: center; color: var(--text-muted); font-size: 0.8rem; padding: 20px 0;",
                text: "📭 阁内无匹配之藏卷"
            });
            return;
        }
        
        items.forEach(note => {
            const card = this.vaultScrollsList.createEl("div", { cls: "recent-note-card" });
            
            let icon = "📝";
            if (note.platform === "B站") icon = "📺";
            else if (note.platform === "抖音") icon = "🎵";
            else if (note.platform === "小红书") icon = "📕";
            
            card.createEl("div", { cls: "recent-note-icon", text: icon });
            
            const content = card.createEl("div", { cls: "recent-note-content" });
            const link = content.createEl("a", { 
                cls: "recent-note-title", 
                text: note.title,
                href: "#"
            });
            
            link.addEventListener("click", (e) => {
                e.preventDefault();
                this.app.workspace.openLinkText(note.title, "", false);
            });
            
            const metaRow = content.createEl("div", { style: "display: flex; gap: 6px; align-items: center; margin-top: 4px;" });
            
            let evClass = note.evidence;
            let evLabel = "其他";
            if (evClass === "subtitle_full") evLabel = "完整";
            else if (evClass === "subtitle_unstable") evLabel = "不稳定";
            else if (evClass === "subtitle_suspect") evLabel = "疑似错配";
            else if (evClass === "toc_metadata") evLabel = "仅目录";
            else if (evClass === "asr_pending") evLabel = "等待 ASR";
            
            metaRow.createEl("span", { cls: `evidence-badge ${evClass}`, text: evLabel });
            metaRow.createEl("span", { cls: "recent-note-time", text: note.date });
        });
    }

    updateTasksUI() {
        if (!this.tasksContainer) return;
        this.tasksContainer.empty();
        
        const tasks = [
            { id: "sync", name: "🔄 仙府归流 (云端同步)" },
            { id: "repair", name: "🛠️ 残卷修复 (自动对齐)" },
            { id: "git", name: "🔱 兵马调度 (Git 备份)" },
            { id: "preview", name: "🌐 本地预览 (开发服务)" }
        ];
        
        tasks.forEach(t => {
            const row = this.tasksContainer.createEl("div", { cls: "task-row" });
            row.createEl("span", { cls: "task-name", text: t.name });
            
            const state = this.taskQueue[t.id];
            let badgeClass = "idle";
            let badgeText = "等待中";
            let styleStr = "";
            
            if (state === "running") {
                badgeClass = "active";
                badgeText = "运行中";
            } else if (state === "success") {
                badgeClass = "success";
                badgeText = "圆满";
                styleStr = "background: rgba(16, 185, 129, 0.12); color: #10b981; border-color: rgba(16, 185, 129, 0.35);";
            } else if (state === "error") {
                badgeClass = "error";
                badgeText = "受阻";
                styleStr = "background: rgba(239, 68, 68, 0.12); color: #f87171; border-color: rgba(239, 68, 68, 0.35);";
            }
            
            const badge = row.createEl("span", { cls: `task-status-badge ${badgeClass}`, text: badgeText });
            if (styleStr) {
                badge.setAttribute("style", styleStr);
            }
        });
    }

    killProcess() {
        if (this.runningProcess) {
            try {
                this.runningProcess.kill();
                this.addLogLine("⏹️ 法阵进程已强制中断。", "warn");
            } catch (e) {}
            this.runningProcess = null;
        }
        this.setRunningState(false);
    }

    setRunningState(isRunning) {
        if (isRunning) {
            this.btnSync.disabled = true;
            this.btnRepair.disabled = true;
            this.btnQuarantine.disabled = true;
            this.btnRestore.disabled = true;
            this.btnGit.disabled = true;
            this.btnPublish.disabled = true;
            this.btnGrab.disabled = true;
            this.btnForceGrab.disabled = true;
        } else {
            this.btnSync.disabled = false;
            this.btnRepair.disabled = false;
            this.btnQuarantine.disabled = false;
            this.btnRestore.disabled = false;
            this.btnGit.disabled = false;
            this.btnPublish.disabled = false;
            this.btnGrab.disabled = false;
            this.btnForceGrab.disabled = false;
        }
    }

    runCommandProcess(cmd, args, cwd, taskName, type) {
        if (this.runningProcess) {
            this.addLogLine("⚠️ 已经有法阵在流转，请先合拢法阵或静候其结印完毕...", "warn");
            return;
        }

        this.taskQueue[type] = "running";
        this.updateTasksUI();
        this.setRunningState(true);
        this.addLogLine(`🚀 启动法阵 [${taskName}]，执行指令: ${cmd} ${args.join(" ")}`, "info");

        try {
            this.runningProcess = spawn(cmd, args, { cwd: cwd });

            this.runningProcess.stdout.on("data", (data) => {
                const text = data.toString("utf8");
                const lines = text.split("\n");
                for (let line of lines) {
                    const trimmed = line.trim();
                    if (!trimmed) continue;
                    
                    let logType = "normal";
                    if (trimmed.includes("❌") || trimmed.includes("Failed") || trimmed.includes("error")) {
                        logType = "error";
                    } else if (trimmed.includes("⚠️") || trimmed.includes("Warn")) {
                        logType = "warn";
                    } else if (trimmed.includes("🔄") || trimmed.includes("🔄")) {
                        logType = "info";
                    } else if (trimmed.includes("💡") || trimmed.includes("🔮") || trimmed.includes("✅") || trimmed.includes("📦") || trimmed.includes("🚀")) {
                        logType = "success";
                    } else if (trimmed.includes("🔮 [同步]") || trimmed.includes("-> AI 判定结果")) {
                        logType = "ai";
                    }
                    this.addLogLine(trimmed, logType);
                }
            });

            this.runningProcess.stderr.on("data", (data) => {
                const text = data.toString("utf8");
                const lines = text.split("\n");
                for (let line of lines) {
                    const trimmed = line.trim();
                    if (trimmed) {
                        this.addLogLine(`[异常] ${trimmed}`, "warn");
                    }
                }
            });

            this.runningProcess.on("close", (code) => {
                this.runningProcess = null;
                this.setRunningState(false);
                if (code === 0) {
                    this.taskQueue[type] = "success";
                    this.addLogLine(`❇️ 法阵合拢，[${taskName}] 圆满收工。`, "success");
                } else {
                    this.taskQueue[type] = "error";
                    this.addLogLine(`❌ [${taskName}] 运转受阻。退出代号: ${code}`, "error");
                }
                this.updateTasksUI();
                this.refreshStats();
            });

            this.runningProcess.on("error", (err) => {
                this.runningProcess = null;
                this.setRunningState(false);
                this.taskQueue[type] = "error";
                this.updateTasksUI();
                this.addLogLine(`❌ [${taskName}] 结印失败: ${err.message}`, "error");
            });

        } catch (err) {
            this.runningProcess = null;
            this.setRunningState(false);
            this.taskQueue[type] = "error";
            this.updateTasksUI();
            this.addLogLine(`❌ 启动法阵进程出错: ${err.message}`, "error");
        }
    }

    runSync() {
        const python = this.plugin.settings.pythonPath;
        const script = this.plugin.settings.scriptPath;
        const cwd = this.plugin.settings.workDir;
        this.runCommandProcess(python, [script, "--sync"], cwd, "同步收件箱", "sync");
    }

    runManualGrab(force = false) {
        const url = this.grabInput.value.trim();
        if (!url) {
            this.addLogLine("⚠️ 请输入需要参悟的网页链接 (URL)！", "warn");
            return;
        }
        const python = this.plugin.settings.pythonPath;
        const script = this.plugin.settings.scriptPath;
        const cwd = this.plugin.settings.workDir;
        
        const args = [script, url, "--preview"];
        if (force) args.push("--force");
        
        this.runCommandProcess(python, args, cwd, "网页抓取", "sync");
        this.grabInput.value = "";
    }

    runRepair() {
        const python = this.plugin.settings.pythonPath;
        const scriptDir = path.dirname(this.plugin.settings.scriptPath);
        const cleanVaultScript = path.join(scriptDir, "clean_vault.py");
        const vaultPath = this.plugin.settings.vaultPath;
        this.runCommandProcess(python, [cleanVaultScript, "--vault", vaultPath, "--repair"], this.plugin.settings.workDir, "自动修复", "repair");
    }

    runQuarantine() {
        const python = this.plugin.settings.pythonPath;
        const scriptDir = path.dirname(this.plugin.settings.scriptPath);
        const cleanVaultScript = path.join(scriptDir, "clean_vault.py");
        const vaultPath = this.plugin.settings.vaultPath;
        this.runCommandProcess(python, [cleanVaultScript, "--vault", vaultPath, "--quarantine"], this.plugin.settings.workDir, "淬炼隔离", "repair");
    }

    runRestore() {
        const python = this.plugin.settings.pythonPath;
        const scriptDir = path.dirname(this.plugin.settings.scriptPath);
        const cleanVaultScript = path.join(scriptDir, "clean_vault.py");
        const vaultPath = this.plugin.settings.vaultPath;
        this.runCommandProcess(python, [cleanVaultScript, "--vault", vaultPath, "--restore"], this.plugin.settings.workDir, "还原残卷", "repair");
    }

    runPublish() {
        const blogCwd = this.plugin.settings.workDir;
        this.runCommandProcess("node", ["scripts/build-graph.mjs"], blogCwd, "编译发布", "preview");
    }

    toggleLocalPreview() {
        if (this.previewProcess) {
            try {
                this.previewProcess.kill();
                this.addLogLine("⏹️ 本地预览开发服务已关闭。", "warn");
            } catch (e) {}
            this.previewProcess = null;
            this.taskQueue.preview = "idle";
            this.updateTasksUI();
            if (this.btnPreview) this.btnPreview.setText("🌐 本地预览");
            return;
        }

        const blogCwd = this.plugin.settings.workDir;
        const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
        
        this.addLogLine(`🚀 启动本地预览服务...`, "info");
        this.taskQueue.preview = "running";
        this.updateTasksUI();
        if (this.btnPreview) this.btnPreview.setText("⏳ 停止预览");

        try {
            this.previewProcess = spawn(npmCmd, ["run", "dev"], { cwd: blogCwd, shell: true });

            this.previewProcess.stdout.on("data", (data) => {
                const text = data.toString("utf8");
                const lines = text.split("\n");
                for (let line of lines) {
                    const trimmed = line.trim();
                    if (trimmed) this.addLogLine(`[DevServer] ${trimmed}`, "normal");
                }
            });

            this.previewProcess.stderr.on("data", (data) => {
                const text = data.toString("utf8");
                const lines = text.split("\n");
                for (let line of lines) {
                    const trimmed = line.trim();
                    if (trimmed) this.addLogLine(`[DevServer Error] ${trimmed}`, "warn");
                }
            });

            this.previewProcess.on("close", (code) => {
                this.previewProcess = null;
                this.taskQueue.preview = "idle";
                this.updateTasksUI();
                if (this.btnPreview) this.btnPreview.setText("🌐 本地预览");
                this.addLogLine(`⏹️ 本地预览服务已退出，代号: ${code}`, "info");
            });

            this.previewProcess.on("error", (err) => {
                this.previewProcess = null;
                this.taskQueue.preview = "error";
                this.updateTasksUI();
                if (this.btnPreview) this.btnPreview.setText("🌐 本地预览");
                this.addLogLine(`❌ 预览服务启动失败: ${err.message}`, "error");
            });

        } catch (err) {
            this.previewProcess = null;
            this.taskQueue.preview = "error";
            this.updateTasksUI();
            if (this.btnPreview) this.btnPreview.setText("🌐 本地预览");
            this.addLogLine(`❌ 启动开发服务出错: ${err.message}`, "error");
        }
    }

    async checkGitStatus() {
        if (!this.kpiValGit) return;
        const vault = this.plugin.settings.vaultPath;
        try {
            if (!fs.existsSync(path.join(vault, ".git"))) {
                this.kpiValGit.setText("无 Git");
                this.kpiValGit.style.color = "#ef4444";
                return;
            }

            const p = spawn("git", ["status", "--porcelain"], { cwd: vault });
            let output = "";
            p.stdout.on("data", (data) => {
                output += data.toString("utf8");
            });

            p.on("close", (code) => {
                if (code !== 0) {
                    this.kpiValGit.setText("错误");
                    this.kpiValGit.style.color = "#ef4444";
                    return;
                }
                const lines = output.split("\n").filter(l => l.trim().length > 0);
                const count = lines.length;
                if (count > 0) {
                    this.kpiValGit.setText(`${count} 卷`);
                    this.kpiValGit.style.color = "var(--text-accent)";
                } else {
                    this.kpiValGit.setText("已同步");
                    this.kpiValGit.style.color = "#10b981";
                }
            });
        } catch (err) {
            this.kpiValGit.setText("异常");
            this.kpiValGit.style.color = "#ef4444";
        }
    }

    runGitSync() {
        if (this.runningProcess) {
            this.addLogLine("⚠️ 已经有法术程序在运转，请稍候...", "warn");
            return;
        }

        const vault = this.plugin.settings.vaultPath;
        this.taskQueue.git = "running";
        this.updateTasksUI();
        this.setRunningState(true);
        this.addLogLine("🚀 启动 Git 备份同步法阵...", "info");
        
        const runCmd = (cmd, args, next) => {
            this.addLogLine(`   执行指令: ${cmd} ${args.join(" ")}`, "info");
            const p = spawn(cmd, args, { cwd: vault });
            
            p.stdout.on("data", (data) => {
                const lines = data.toString("utf8").split("\n");
                for (let line of lines) {
                    const t = line.trim();
                    if (t) this.addLogLine(`[Git] ${t}`, "normal");
                }
            });

            p.stderr.on("data", (data) => {
                const lines = data.toString("utf8").split("\n");
                for (let line of lines) {
                    const t = line.trim();
                    if (t) this.addLogLine(`[Git 提示] ${t}`, "info");
                }
            });

            p.on("close", (code) => {
                if (code !== 0) {
                    if (args[0] === "commit" && code === 1) {
                        this.addLogLine("   无新文件需要提交，继续同步...", "info");
                        next();
                        return;
                    }
                    this.addLogLine(`❌ Git 指令 ${cmd} ${args[0]} 异常退出，代号: ${code}`, "error");
                    this.runningProcess = null;
                    this.setRunningState(false);
                    this.taskQueue.git = "error";
                    this.updateTasksUI();
                    this.checkGitStatus();
                    return;
                }
                next();
            });

            p.on("error", (err) => {
                this.addLogLine(`❌ 执行 Git 命令失败: ${err.message}`, "error");
                this.runningProcess = null;
                this.setRunningState(false);
                this.taskQueue.git = "error";
                this.updateTasksUI();
                this.checkGitStatus();
            });
            
            this.runningProcess = p;
        };

        const step4 = () => {
            runCmd("git", ["push"], () => {
                this.runningProcess = null;
                this.setRunningState(false);
                this.taskQueue.git = "success";
                this.updateTasksUI();
                this.addLogLine("❇️ Git 备份同步圆满结束！云端已与本地一致。", "success");
                this.checkGitStatus();
            });
        };

        const step3 = () => {
            runCmd("git", ["pull", "--rebase"], () => {
                step4();
            });
        };

        const step2 = () => {
            const dateStr = new Date().toISOString().replace("T", " ").substring(0, 19);
            runCmd("git", ["commit", "-m", `蛤蟆祥自动备份 [${dateStr}]`], () => {
                step3();
            });
        };

        const step1 = () => {
            runCmd("git", ["add", "."], () => {
                step2();
            });
        };

        step1();
    }
}

class HamasxiangConsoleSettingTab extends PluginSettingTab {
    constructor(app, plugin) {
        super(app, plugin);
        this.plugin = plugin;
    }

    display() {
        const { containerEl } = this;
        containerEl.empty();
        containerEl.createEl('h2', { text: '蛤蟆祥控制台 设置 (Hamasxiang Console Settings)' });

        new Setting(containerEl)
            .setName('Python 执行路径')
            .setDesc('系统 Python 解释器的路径 (例如 python, python3, 或 C:\\Python310\\python.exe)')
            .addText(text => text
                .setPlaceholder('python')
                .setValue(this.plugin.settings.pythonPath)
                .onChange(async (value) => {
                    this.plugin.settings.pythonPath = value.trim();
                    await this.plugin.saveSettings();
                }));

        new Setting(containerEl)
            .setName('AutoCLI 脚本绝对路径')
            .setDesc('autocli.py 的绝对路径')
            .addText(text => text
                .setPlaceholder('C:\\...\\autocli.py')
                .setValue(this.plugin.settings.scriptPath)
                .onChange(async (value) => {
                    this.plugin.settings.scriptPath = value.trim();
                    await this.plugin.saveSettings();
                }));

        new Setting(containerEl)
            .setName('工作目录 (Cwd)')
            .setDesc('运行 Python 脚本时的当前工作目录')
            .addText(text => text
                .setPlaceholder('C:\\...\\personal-blog')
                .setValue(this.plugin.settings.workDir)
                .onChange(async (value) => {
                    this.plugin.settings.workDir = value.trim();
                    await this.plugin.saveSettings();
                }));

        new Setting(containerEl)
            .setName('Cloudflare Worker URL')
            .setDesc('收集箱的 API 接口 URL')
            .addText(text => text
                .setPlaceholder('https://mail.oblogsidian.fun/inbox')
                .setValue(this.plugin.settings.workerUrl)
                .onChange(async (value) => {
                    this.plugin.settings.workerUrl = value.trim();
                    await this.plugin.saveSettings();
                }));

        new Setting(containerEl)
            .setName('Obsidian 库绝对路径')
            .setDesc('当前 Obsidian 库 of the absolute path')
            .addText(text => text
                .setPlaceholder('C:\\Users\\...\\Obsidian Vault')
                .setValue(this.plugin.settings.vaultPath)
                .onChange(async (value) => {
                    this.plugin.settings.vaultPath = value.trim();
                    await this.plugin.saveSettings();
                }));
    }
}

module.exports = HamasxiangConsolePlugin;
