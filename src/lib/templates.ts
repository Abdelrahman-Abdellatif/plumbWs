import { EXAMPLES } from "../dsl";
import { uid, type Diagram, type DiagramType, type Layout } from "./db";

const t = (text: string) => (text ? [{ type: "text", text }] : undefined);
const h = (level: number, text: string) => ({ type: "heading", attrs: { level }, content: t(text) });
const p = (text = "") => ({ type: "paragraph", content: t(text) });
const ul = (items: string[]) => ({
  type: "bulletList",
  content: items.map((i) => ({ type: "listItem", content: [p(i)] })),
});
const tasks = (items: string[]) => ({
  type: "taskList",
  content: items.map((i) => ({ type: "taskItem", attrs: { checked: false }, content: [p(i)] })),
});
const table = (rows: string[][]) => ({
  type: "table",
  content: rows.map((r, ri) => ({
    type: "tableRow",
    content: r.map((c) => ({ type: ri === 0 ? "tableHeader" : "tableCell", content: [p(c)] })),
  })),
});
const embed = (id: string) => ({ type: "diagramEmbed", attrs: { id } });
const doc = (...content: any[]) => ({ type: "doc", content });

export interface Template {
  id: string;
  name: string;
  description: string;
  icon: string; // lucide-react icon name
  build: () => { title: string; doc: any; diagrams: Diagram[]; layout: Layout };
}

const dia = (type: DiagramType, name: string, code = EXAMPLES[type]): Diagram => ({ id: uid(), type, name, code });

export const TEMPLATES: Template[] = [
  {
    id: "blank",
    name: "Blank file",
    description: "An empty document and canvas.",
    icon: "File",
    build: () => ({ title: "Untitled", doc: doc(p()), diagrams: [], layout: "both" }),
  },
  {
    id: "design-doc",
    name: "Design document",
    description: "Plan a system: goals, proposal, architecture, risks.",
    icon: "FileText",
    build: () => {
      const d = dia("architecture", "System architecture");
      return {
        title: "Design doc",
        layout: "both",
        diagrams: [d],
        doc: doc(
          h(1, "Design doc: <feature name>"),
          p("Author · Date · Status: Draft"),
          h(2, "Context"),
          p("What problem are we solving and why now?"),
          h(2, "Goals"),
          ul(["Goal one", "Goal two"]),
          h(2, "Non-goals"),
          ul(["Things we will not do"]),
          h(2, "Proposal"),
          p("Describe the solution. The diagram below is editable as code."),
          embed(d.id),
          h(2, "Alternatives considered"),
          p(),
          h(2, "Risks & open questions"),
          tasks(["Question to answer", "Risk to check"])
        ),
      };
    },
  },
  {
    id: "study-notes",
    name: "Study notes",
    description: "Learn a topic: key ideas, summary, review questions.",
    icon: "GraduationCap",
    build: () => {
      const d = dia("flowchart", "Learning loop");
      return {
        title: "Study notes",
        layout: "both",
        diagrams: [d],
        doc: doc(
          h(1, "Topic name"),
          p("Source: book / course / lecture"),
          h(2, "Key ideas"),
          ul(["Idea 1", "Idea 2", "Idea 3"]),
          h(2, "How it fits together"),
          embed(d.id),
          h(2, "Summary in my own words"),
          p(),
          h(2, "Questions to review"),
          tasks(["What is …?", "Why does …?", "How would I explain … to a friend?"])
        ),
      };
    },
  },
  {
    id: "project-plan",
    name: "Project plan",
    description: "Milestones, tasks, owners and a process map.",
    icon: "Kanban",
    build: () => {
      const d = dia("bpmn", "Process");
      return {
        title: "Project plan",
        layout: "both",
        diagrams: [d],
        doc: doc(
          h(1, "Project name"),
          h(2, "Overview"),
          p("One paragraph about what we are building and for whom."),
          h(2, "Milestones"),
          table([
            ["Milestone", "Date", "Status"],
            ["Research", "", "Not started"],
            ["First version", "", "Not started"],
            ["Launch", "", "Not started"],
          ]),
          h(2, "Tasks"),
          tasks(["Set up project", "Write the plan", "Build the first part"]),
          h(2, "Process"),
          embed(d.id),
          h(2, "Risks"),
          ul(["Risk and how we reduce it"])
        ),
      };
    },
  },
  {
    id: "database",
    name: "Database design",
    description: "Tables, columns and relations as an ERD.",
    icon: "Database",
    build: () => {
      const d = dia("erd", "Data model");
      return {
        title: "Database design",
        layout: "both",
        diagrams: [d],
        doc: doc(h(1, "Data model"), embed(d.id), h(2, "Notes"), ul(["Indexes", "Constraints", "Migrations"])),
      };
    },
  },
  {
    id: "api-flow",
    name: "API flow",
    description: "Request/response flow as a sequence diagram.",
    icon: "ArrowRightLeft",
    build: () => {
      const d = dia("sequence", "Request flow");
      return {
        title: "API flow",
        layout: "both",
        diagrams: [d],
        doc: doc(h(1, "API flow"), embed(d.id), h(2, "Endpoints"), table([["Method", "Path", "Description"], ["GET", "/lessons", "List lessons"]])),
      };
    },
  },
  {
    id: "meeting",
    name: "Meeting notes",
    description: "Agenda, notes, decisions and action items.",
    icon: "Users",
    build: () => ({
      title: "Meeting notes",
      layout: "doc",
      diagrams: [],
      doc: doc(
        h(1, "Meeting: <topic>"),
        p("Date · Attendees"),
        h(2, "Agenda"),
        ul(["Item"]),
        h(2, "Notes"),
        p(),
        h(2, "Decisions"),
        ul(["Decision"]),
        h(2, "Action items"),
        tasks(["Who does what by when"])
      ),
    }),
  },
  {
    id: "whiteboard",
    name: "Whiteboard",
    description: "Just the infinite canvas for sketching and brainstorming.",
    icon: "PenTool",
    build: () => ({ title: "Whiteboard", layout: "canvas", diagrams: [], doc: doc(p()) }),
  },
];
