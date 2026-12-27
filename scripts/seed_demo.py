import json
import sys
import urllib.request

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5055"

COURSES = [
    ("c-net", "شبكات الحاسب", "IT301"),
    ("c-db", "قواعد البيانات", "IT205"),
    ("c-sec", "أمن المعلومات", "IT410"),
    ("c-web", "برمجة الويب", "IT220"),
]

LECTURES = [
    ("l1", "c-net", 1, "مقدمة في TCP/IP", "طبقات النموذج، الفرق بين TCP و UDP، والمصطلحات الأساسية.", "studied"),
    ("l2", "c-net", 2, "التقسيم والتوجيه", "Subnetting عملي على /24 و /26، وحساب عدد الأجهزة في كل شبكة.", "studied"),
    ("l3", "c-net", 3, "DNS و DHCP", "إزاي الجهاز بياخد عنوانه، وإزاي الاسم بيتحول لعنوان.", "revise"),
    ("l4", "c-net", 4, "الشبكات اللاسلكية وأمنها", "WPA2 و WPA3، وأشهر أخطاء إعداد الراوتر.", "new"),
    ("l5", "c-net", 5, "مراجعة منتصف الترم", "مراجعة الأسئلة المتوقعة وحل نماذج الامتحان.", "new"),
    ("l6", "c-db", 1, "تصميم قواعد البيانات", "الكيانات والعلاقات، ورسم ERD لمشروع صغير.", "studied"),
    ("l7", "c-db", 2, "استعلامات SQL", "SELECT و JOIN بأنواعه، وأمثلة على بيانات حقيقية.", "revise"),
    ("l8", "c-db", 3, "الفهارس والأداء", "إمتى يعمل الفهرس فرق فعلي، وإمتى يبطأ الكتابة.", "new"),
    ("l9", "c-sec", 1, "التشفير المتماثل", "AES ووضع CBC، والفرق بين التشفير والهاش.", "studied"),
    ("l10", "c-sec", 2, "المفتاح العام", "RSA وتبادل المفاتيح، وشهادة HTTPS.", "new"),
    ("l11", "c-sec", 3, "هجمات التصيّد", "أمثلة حقيقية وتحليل رسالة مشبوهة.", "revise"),
    ("l12", "c-web", 1, "أساسيات الصفحة", "HTML الدلالي و CSS للموبايل.", "studied"),
    ("l13", "c-web", 2, "JavaScript والـ DOM", "التعامل مع الأحداث وتحديث الصفحة من غير إعادة تحميل.", "new"),
]


def main():
    payload = {
        "since": 0,
        "courses": [
            {"id": cid, "name": name, "code": code, "updated_at": f"2026-12-{10:02d}T18:00:00+00:00"}
            for cid, name, code in COURSES
        ],
        "lectures": [
            {
                "id": lid,
                "course_id": cid,
                "title": title,
                "week": week,
                "notes": notes,
                "status": status,
                "updated_at": f"2026-12-{11:02d}T18:00:00+00:00",
            }
            for lid, cid, week, title, notes, status in LECTURES
        ],
    }
    request = urllib.request.Request(
        f"{BASE}/api/sync",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(request) as response:
        result = json.loads(response.read())
    print(
        f"seeded {len(result['accepted']['courses'])} courses and "
        f"{len(result['accepted']['lectures'])} lectures, rev {result['rev']}"
    )


if __name__ == "__main__":
    main()
