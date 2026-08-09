// 无锡学院（cwxu.edu.cn）拾光课程表适配脚本
// 基于正方教务学生个人课表页面解析

const TIME_SLOTS = [
    { number: 1, startTime: "08:00", endTime: "08:45" },
    { number: 2, startTime: "08:55", endTime: "09:40" },
    { number: 3, startTime: "10:10", endTime: "10:55" },
    { number: 4, startTime: "11:05", endTime: "11:50" },
    { number: 5, startTime: "13:45", endTime: "14:30" },
    { number: 6, startTime: "14:40", endTime: "15:25" },
    { number: 7, startTime: "15:55", endTime: "16:40" },
    { number: 8, startTime: "16:50", endTime: "17:35" },
    { number: 9, startTime: "18:45", endTime: "19:30" },
    { number: 10, startTime: "19:40", endTime: "20:25" },
    { number: 11, startTime: "20:35", endTime: "21:20" }
];

function parseSections(rawText) {
    const match = String(rawText || "").match(/(\d+)(?:\s*[-~至]\s*(\d+))?/);
    if (!match) return [];

    const start = Number(match[1]);
    const end = Number(match[2] || match[1]);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || start > end) {
        return [];
    }

    return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}

function parseWeeks(rawText) {
    const weeks = new Set();
    const normalized = String(rawText || "")
        .replace(/周数[:：]?/g, "")
        .replace(/第/g, "")
        .replace(/[，、；;]/g, ",")
        .replace(/（/g, "(")
        .replace(/）/g, ")");

    normalized.split(",").forEach((segment) => {
        const cleanSegment = segment.replace(/周/g, "").trim();
        if (!cleanSegment) return;

        const isOdd = cleanSegment.includes("单");
        const isEven = cleanSegment.includes("双");
        const rangeMatch = cleanSegment.match(/(\d+)(?:\s*[-~至]\s*(\d+))?/);
        if (!rangeMatch) return;

        const start = Number(rangeMatch[1]);
        const end = Number(rangeMatch[2] || rangeMatch[1]);
        if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || start > end) return;

        for (let week = start; week <= end; week += 1) {
            if (isOdd && week % 2 === 0) continue;
            if (isEven && week % 2 !== 0) continue;
            weeks.add(week);
        }
    });

    return Array.from(weeks).sort((left, right) => left - right);
}

function parseCourseInfo(infoText) {
    const normalized = String(infoText || "").replace(/（/g, "(").replace(/）/g, ")");
    const sectionMatch = normalized.match(/\((\d+(?:\s*[-~至]\s*\d+)?节)\)/);
    if (!sectionMatch) return { sections: [], weeks: [] };

    const sections = parseSections(sectionMatch[1]);
    const weekText = normalized.replace(sectionMatch[0], "").trim();
    return { sections, weeks: parseWeeks(weekText) };
}

function cleanCourseName(rawText) {
    return String(rawText || "").replace(/[●★○]/g, "").trim();
}

function cleanLabel(rawText, labelPattern, fallback) {
    const value = String(rawText || "").replace(labelPattern, "").trim();
    return value || fallback;
}

function parseTable() {
    const $ = window.jQuery;
    if (!$) return [];

    const courses = [];
    $("#kbgrid_table_0 td.td_wrap").each((cellIndex, cell) => {
        const day = Number(String($(cell).attr("id") || "").split("-")[0]);
        if (!Number.isInteger(day) || day < 1 || day > 7) return;

        $(cell).find(".timetable_con.text-left").each((courseIndex, courseNode) => {
            const course = $(courseNode);
            const name = cleanCourseName(course.find(".title font").text() || course.find(".title").text());
            const infoText = course.find("p").eq(0).find("font").eq(1).text().trim();
            const position = cleanLabel(course.find("p").eq(1).find("font").text(), /^上课地点[:：]?\s*/, "待定");
            const teacher = cleanLabel(course.find("p").eq(2).find("font").text(), /^教师\s*[:：]?\s*/, "未知");
            const { sections, weeks } = parseCourseInfo(infoText);

            if (!name || !sections.length || !weeks.length) return;
            courses.push({
                name,
                teacher,
                position,
                day,
                startSection: sections[0],
                endSection: sections[sections.length - 1],
                weeks
            });
        });
    });

    return courses;
}

function parseList() {
    const $ = window.jQuery;
    if (!$) return [];

    const courses = [];
    $("#kblist_table tbody").each((day, tbody) => {
        if (day < 1 || day > 7) return;

        let sections = [];
        $(tbody).find("tr:not(:first-child)").each((rowIndex, row) => {
            const cells = $(row).find("td");
            let contentCell;
            if (cells.length > 1) {
                sections = parseSections(cells.eq(0).text());
                contentCell = cells.eq(1);
            } else {
                contentCell = cells.eq(0);
            }

            if (!sections.length) return;

            const fonts = contentCell.find("p font");
            const name = cleanCourseName(contentCell.find(".title").text());
            const weeks = parseWeeks(fonts.eq(0).text());
            const position = cleanLabel(fonts.eq(1).text(), /^上课地点[:：]?\s*/, "待定");
            const teacher = cleanLabel(fonts.eq(2).text(), /^教师\s*[:：]?\s*/, "未知");

            if (!name || !weeks.length) return;
            courses.push({
                name,
                teacher,
                position,
                day,
                startSection: sections[0],
                endSection: sections[sections.length - 1],
                weeks
            });
        });
    });

    return courses;
}

function removeDuplicates(courses) {
    const uniqueCourses = new Map();
    courses.forEach((course) => {
        const key = [
            course.name,
            course.teacher,
            course.position,
            course.day,
            course.startSection,
            course.endSection,
            course.weeks.join(",")
        ].join("|");
        if (!uniqueCourses.has(key)) uniqueCourses.set(key, course);
    });
    return Array.from(uniqueCourses.values());
}

function buildCourseConfig(courses) {
    const weeks = courses.flatMap((course) => course.weeks);
    return {
        semesterTotalWeeks: weeks.length ? Math.max(...weeks) : 20,
        firstDayOfWeek: 1
    };
}

function detectViewType() {
    const declaredType = document.querySelector("#shcPDF")?.dataset?.type;
    if (declaredType === "list" && document.querySelector("#kblist_table")) return "list";
    if (document.querySelector("#kbgrid_table_0")) return "table";
    if (document.querySelector("#kblist_table")) return "list";
    return null;
}

async function scrapeAndParseCourses() {
    AndroidBridge.showToast("正在检查页面并解析课程数据...");
    const tips = "1. 登录无锡学院教务系统\n2. 进入信息查询中的学生个人课表查询\n3. 选择正确的学年、学期并点击【查询】\n4. 确认页面已显示课表\n5. 点击下方【一键导入】";

    const viewType = detectViewType();
    if (!viewType) {
        await window.AndroidBridgePromise.showAlert(
            "导入失败",
            `当前页面不是已加载完成的学生课表页面，请检查：\n${tips}`,
            "确定"
        );
        return null;
    }

    try {
        const courses = removeDuplicates(viewType === "list" ? parseList() : parseTable());
        if (!courses.length) {
            await window.AndroidBridgePromise.showAlert(
                "导入失败",
                `未解析到课程，请确认所选学年学期有课并已点击查询。\n${tips}`,
                "确定"
            );
            return null;
        }

        return { courses, config: buildCourseConfig(courses) };
    } catch (error) {
        console.error("CWXU: Parse error", error);
        await window.AndroidBridgePromise.showAlert(
            "解析失败",
            `解析课表时发生错误：${error.message}`,
            "确定"
        );
        return null;
    }
}

async function saveCourses(courses) {
    try {
        await window.AndroidBridgePromise.saveImportedCourses(JSON.stringify(courses));
        return true;
    } catch (error) {
        console.error("CWXU: Save courses error", error);
        await window.AndroidBridgePromise.showAlert("保存失败", `课程保存失败：${error.message}`, "确定");
        return false;
    }
}

async function saveOptionalSettings(config) {
    try {
        await window.AndroidBridgePromise.saveCourseConfig(JSON.stringify(config));
    } catch (error) {
        console.error("CWXU: Save config error", error);
        AndroidBridge.showToast(`课表配置保存失败：${error.message}`);
    }

    try {
        await window.AndroidBridgePromise.savePresetTimeSlots(JSON.stringify(TIME_SLOTS));
    } catch (error) {
        console.error("CWXU: Save time slots error", error);
        AndroidBridge.showToast(`作息时间保存失败：${error.message}`);
    }
}

async function runImportFlow() {
    const confirmed = await window.AndroidBridgePromise.showAlert(
        "无锡学院课表导入",
        "请先登录教务系统，进入学生个人课表查询页面，选择学年学期并点击查询。",
        "开始导入"
    );
    if (!confirmed) {
        AndroidBridge.showToast("已取消导入。");
        return;
    }

    if (typeof window.jQuery === "undefined") {
        await window.AndroidBridgePromise.showAlert(
            "导入失败",
            "当前页面未加载课表所需组件，请刷新页面或重新进入学生个人课表查询。",
            "确定"
        );
        return;
    }

    const result = await scrapeAndParseCourses();
    if (!result) return;

    const saved = await saveCourses(result.courses);
    if (!saved) return;

    await saveOptionalSettings(result.config);
    AndroidBridge.showToast(`课程导入成功，共导入 ${result.courses.length} 条课程安排。`);
    AndroidBridge.notifyTaskCompletion();
}

runImportFlow();
