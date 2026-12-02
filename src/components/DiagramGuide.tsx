import { useMemo, useState } from "react";
import { BookOpen, Copy, RotateCcw } from "lucide-react";
import { renderDiagram, EXAMPLES } from "../dsl";
import type { DiagramType } from "../lib/db";
import { useTheme } from "../lib/theme";
import { Modal, toast } from "./ui";

interface Lesson {
  title: string;
  text: string;
  code: string;
}

const COMMON: Lesson[] = [
  {
    title: "Settings for any diagram",
    text: "Put these on their own line, usually at the top. They change the look of the whole diagram.",
    code: `title My first diagram
direction right        // down, up, left, right
colorMode pastel       // pastel, bold, outline
styleMode shadow       // plain, shadow, watercolor
typeface clean         // clean, rough, mono
connectorStyle elbow   // elbow, straight, arc
colors auto            // auto (colorful) or plain

A > B > C`,
  },
];

const GUIDE: Record<DiagramType, { intro: string; lessons: Lesson[] }> = {
  flowchart: {
    intro: "A flow chart shows steps and decisions. You write one thing per line: a shape, or a connection between shapes.",
    lessons: [
      {
        title: "1. Shapes (nodes)",
        text: "Write a name on its own line to make a box. Add options inside [ ] : shape, icon, color, label.",
        code: `Start [shape: oval, icon: flag]
Read the chapter [icon: book-open]
Is it clear? [shape: diamond]
Done [shape: oval, icon: check, color: green]`,
      },
      {
        title: "2. Connections",
        text: "Use > to draw an arrow. Add a label after a colon. Chain arrows A > B > C, or branch with commas A > B, C.",
        code: `Start > Read > Clear?
Clear? > Done: yes
Clear? > Read again: no
Read again > Read`,
      },
      {
        title: "3. Arrow types",
        text: "> arrow   < reverse   <> both ways   - line   -- dashed line   --> dashed arrow",
        code: `A > B
C < D
E <> F
G - H
I -- J
K --> L`,
      },
      {
        title: "4. Groups",
        text: "Put shapes inside { } to group them. Groups can have a color and an icon, and can be nested.",
        code: `Morning [color: orange, icon: sun] {
  Wake up
  Breakfast
}
Study [color: purple, icon: book] {
  Math
  Physics
}
Wake up > Breakfast > Math > Physics`,
      },
      {
        title: "5. All shapes",
        text: "rectangle (default), oval, circle, diamond, cylinder, document, ellipse, hexagon, parallelogram, star, trapezoid, triangle",
        code: `direction right
rect
oval [shape: oval]
circle [shape: circle]
diamond [shape: diamond]
cylinder [shape: cylinder]
doc [shape: document]
hexagon [shape: hexagon]
star [shape: star]`,
      },
    ],
  },
  architecture: {
    intro: "An architecture diagram shows systems and how they talk. Each node is an icon with a name, and groups are boxes around them (like a cloud network).",
    lessons: [
      {
        title: "1. Nodes with icons",
        text: "Write a name, then [icon: …]. Icons: any Lucide icon name (server, database, cloud, user, globe, lock …) and cloud names like aws-ec2, aws-s3, gcp-…, azure-….",
        code: `Browser [icon: monitor]
Server [icon: server]
Database [icon: database]
Files [icon: aws-s3]

Browser > Server > Database
Server > Files`,
      },
      {
        title: "2. Groups (networks, regions, services)",
        text: "Wrap nodes in { }. Groups can be nested and connected too.",
        code: `Cloud [icon: cloud, color: blue] {
  Backend [color: green] {
    API [icon: server]
    Worker [icon: cpu]
  }
  DB [icon: database]
}
User [icon: user]
User > API: HTTPS
API > Worker, DB`,
      },
      {
        title: "3. Labels, colors and dashed links",
        text: "Add text after a colon. Put [color: red] after the label to color one arrow. Use --> for optional or async flows.",
        code: `App [icon: smartphone]
Queue [icon: list-ordered]
Email [icon: mail]
App > Queue: send job [color: orange]
Queue --> Email: later`,
      },
    ],
  },
  sequence: {
    intro: "A sequence diagram shows messages between people or systems, in time order from top to bottom.",
    lessons: [
      {
        title: "1. Messages",
        text: "From > To: message. Use --> for replies (dashed). The order of first use decides the columns.",
        code: `Student [icon: user] > Teacher [icon: graduation-cap]: Question
Teacher --> Student: Answer`,
      },
      {
        title: "2. Activation and numbering",
        text: "activate X / deactivate X shows when someone is busy. autoNumber on numbers each message.",
        code: `autoNumber on
Client > Server: request
activate Server
Server > Server: think
Server --> Client: response
deactivate Server`,
      },
      {
        title: "3. Blocks: if / loop / parallel",
        text: "opt = optional, loop = repeat, alt … else = if/else, par … and = at the same time, break = stop.",
        code: `User > App: Log in
alt [label: password ok] {
  App --> User: Welcome
} else [label: wrong] {
  App --> User: Try again
}
loop [label: every day] {
  App > User: Reminder
}`,
      },
    ],
  },
  erd: {
    intro: "An ERD shows database tables, their columns, and how tables relate.",
    lessons: [
      {
        title: "1. Tables",
        text: "Table name, then { } with one column per line: name type extra (pk = primary key, fk = foreign key).",
        code: `students [icon: user] {
  id int pk
  name string
  classId int fk
}
classes [icon: school] {
  id int pk
  title string
}`,
      },
      {
        title: "2. Relations",
        text: "table.column > table.column. Arrow shows cardinality: > many-to-one, < one-to-many, - one-to-one, <> many-to-many. Use notation crows-foot for crow's foot symbols.",
        code: `notation crows-foot
students { id int pk
  classId int fk }
classes { id int pk }
courses { id int pk }
students.classId > classes.id
students <> courses`,
      },
    ],
  },
  bpmn: {
    intro: "A BPMN (swimlane) diagram shows a process across people or teams. Pools are big boxes, lanes are rows inside them.",
    lessons: [
      {
        title: "1. Pools, lanes and steps",
        text: "Pool { Lane { steps } }. Steps are activities by default; use [type: event] for start/end circles and [type: gateway] for decisions.",
        code: `School [color: purple] {
  Student {
    Start [type: event]
    Submit homework
  }
  Teacher {
    Grade it
    Passed? [type: gateway]
    End [type: event]
  }
}
Start > Submit homework > Grade it > Passed?
Passed? > End: yes
Passed? > Submit homework: no`,
      },
    ],
  },
};

export function DiagramGuide(props: { onClose: () => void; initialType?: DiagramType }) {
  const [type, setType] = useState<DiagramType>(props.initialType ?? "flowchart");
  const g = GUIDE[type];
  const lessons = [...g.lessons, ...COMMON.map((c) => ({ ...c }))];
  return (
    <Modal
      title={
        <span className="row">
          <BookOpen size={17} color="var(--accent)" /> Diagram guide — write diagrams as text
        </span>
      }
      wide
      onClose={props.onClose}
    >
      <div className="modal-body guide">
        <div className="seg" style={{ marginBottom: 12, flexWrap: "wrap" }}>
          {(Object.keys(GUIDE) as DiagramType[]).map((t) => (
            <button key={t} className={t === type ? "on" : ""} onClick={() => setType(t)}>
              {t === "erd" ? "ERD" : t === "bpmn" ? "BPMN" : t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
        <p className="muted" style={{ marginTop: 0 }}>
          {g.intro} Lines starting with <code>//</code> are comments. Edit any example below — the picture updates as you type.
        </p>
        {lessons.map((l, i) => (
          <Playground key={type + i} type={type} lesson={l} />
        ))}
        <Playground key={type + "full"} type={type} lesson={{ title: "Full example", text: "A bigger example you can copy and change.", code: EXAMPLES[type] }} />
      </div>
    </Modal>
  );
}

function Playground({ type, lesson }: { type: DiagramType; lesson: Lesson }) {
  const [code, setCode] = useState(lesson.code);
  const [theme] = useTheme();
  const r = useMemo(() => renderDiagram(type, code, theme === "dark"), [type, code, theme]);
  return (
    <div className="lesson">
      <div className="row">
        <b>{lesson.title}</b>
        <span className="spacer" />
        <button className="btn ghost icon" title="Reset" onClick={() => setCode(lesson.code)}>
          <RotateCcw size={14} />
        </button>
        <button className="btn ghost icon" title="Copy code" onClick={() => (navigator.clipboard.writeText(code), toast("Copied"))}>
          <Copy size={14} />
        </button>
      </div>
      <p className="muted">{lesson.text}</p>
      <div className="lesson-body">
        <textarea className="lesson-code" spellCheck={false} wrap="off" value={code} onChange={(e) => setCode(e.target.value)} rows={Math.min(14, code.split("\n").length + 1)} />
        <div className="lesson-preview">
          {r.error ? <span style={{ color: "var(--danger)", fontSize: 12.5 }}>{r.error.line ? `Line ${r.error.line}: ` : ""}{r.error.message}</span> : <div dangerouslySetInnerHTML={{ __html: r.svg }} />}
        </div>
      </div>
    </div>
  );
}
