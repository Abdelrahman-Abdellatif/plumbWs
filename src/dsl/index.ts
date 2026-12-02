import type { DiagramType } from "../lib/db";
import { DslError } from "./common";
import { renderGraph } from "./graph";
import { renderErd } from "./erd";
import { renderSequence } from "./sequence";
import { renderBpmn } from "./bpmn";

export interface RenderResult {
  svg: string;
  width: number;
  height: number;
  error?: { message: string; line?: number };
}

const cache = new Map<string, RenderResult>();

export function renderDiagram(type: DiagramType, code: string, dark = false): RenderResult {
  const key = type + "|" + dark + "|" + code;
  const hit = cache.get(key);
  if (hit) return hit;
  let res: RenderResult;
  try {
    switch (type) {
      case "flowchart":
        res = renderGraph(code, "flowchart", dark);
        break;
      case "architecture":
        res = renderGraph(code, "architecture", dark);
        break;
      case "erd":
        res = renderErd(code, dark);
        break;
      case "sequence":
        res = renderSequence(code, dark);
        break;
      case "bpmn":
        res = renderBpmn(code, dark);
        break;
      default:
        throw new Error("Unknown diagram type " + type);
    }
  } catch (e: any) {
    res = {
      svg: "",
      width: 0,
      height: 0,
      error: { message: e?.message ?? String(e), line: e instanceof DslError ? e.line : undefined },
    };
  }
  if (cache.size > 200) cache.clear();
  cache.set(key, res);
  return res;
}

export const DIAGRAM_TYPES: { type: DiagramType; label: string; desc: string }[] = [
  { type: "flowchart", label: "Flow chart", desc: "Processes, decisions, user flows" },
  { type: "architecture", label: "Cloud architecture", desc: "Systems, services and infrastructure" },
  { type: "sequence", label: "Sequence", desc: "Messages between actors over time" },
  { type: "erd", label: "Entity relationship", desc: "Database tables and relations" },
  { type: "bpmn", label: "BPMN / swimlanes", desc: "Business processes across roles" },
];

export const EXAMPLES: Record<DiagramType, string> = {
  flowchart: `// Flow chart: nodes, shapes and connections
direction down

Start [shape: oval, icon: flag, color: green]
Write notes [icon: pencil]
Understood? [shape: diamond, color: orange]
Make flashcards [icon: layers]
Review again [icon: repeat]
Done [shape: oval, icon: check, color: blue]

Start > Write notes > Understood?
Understood? > Make flashcards: Yes
Understood? > Review again: No
Review again > Write notes
Make flashcards > Done
`,
  architecture: `// Cloud architecture
direction right

Users [icon: users]
CDN [icon: globe, color: purple]

VPC [icon: network, color: blue] {
  API Gateway [icon: aws-api-gateway]
  Services [color: green] {
    Auth Service [icon: shield-check]
    Notes Service [icon: server]
  }
  Cache [icon: zap, color: orange]
}

Database [icon: database, color: red]
Storage [icon: aws-s3]

Users > CDN > API Gateway
API Gateway > Auth Service, Notes Service
Notes Service > Cache: hot reads
Notes Service > Database
Notes Service --> Storage: attachments
`,
  sequence: `// Sequence diagram
autoNumber on

Student [icon: user, color: blue]
App [icon: monitor, color: purple]
Server [icon: server, color: green]
DB [icon: database, color: orange]

Student > App: Open course
App > Server: GET /lessons
activate Server
Server > DB: Query lessons
DB --> Server: Rows
alt [label: cached] {
  Server --> App: Cached lessons
} else [label: fresh] {
  Server > Server: Build response
  Server --> App: Lessons
}
deactivate Server
App --> Student: Show lessons
`,
  erd: `// Entity relationship diagram
notation crows-foot

users [icon: user, color: blue] {
  id string pk
  name string
  email string unique
  teamId string fk
}

teams [icon: users, color: green] {
  id string pk
  name string
}

notes [icon: file-text, color: orange] {
  id string pk
  authorId string fk
  title string
  body text
}

users.teamId > teams.id
notes.authorId > users.id
`,
  bpmn: `// BPMN swimlanes
Online Store [color: blue] {
  Customer {
    Start [type: event, color: green]
    Place order
  }
  Shop {
    Check stock [type: gateway, color: orange]
    Ship order
    Refund
    End [type: event, color: red]
  }
}

Start > Place order > Check stock
Check stock > Ship order: In stock
Check stock > Refund: Out of stock
Ship order > End
Refund > End
`,
};

export const SYNTAX_HELP: Record<DiagramType, string> = {
  flowchart: `NODES      Name [shape: diamond, icon: flag, color: blue, label: "Text"]
SHAPES     rectangle, oval, circle, diamond, cylinder, document, ellipse,
           hexagon, parallelogram, star, trapezoid, triangle
GROUPS     Group name [color: green] { A, B }
LINKS      A > B   A < B   A <> B   A - B   A -- B   A --> B
           A > B, C       A > B > C       A > B: label [color: red]
SETTINGS   direction down|up|left|right   colorMode pastel|bold|outline
           styleMode plain|shadow|watercolor   typeface clean|rough|mono
           textSize small|medium|large   connectorStyle elbow|straight|arc
           title My diagram   colors auto|plain
LEGEND     legend [position: bottom] { [color: red, label: Error] }`,
  architecture: `NODES      Server [icon: aws-ec2, color: blue]
ICONS      Any Lucide icon name (server, database, cloud, user, ...)
           plus aws-*, gcp-*, azure-* names mapped to similar icons
GROUPS     VPC [icon: network] { Server, DB }   (groups can nest)
LINKS      A > B   A <> B   A --> B: label   Group > Node
SETTINGS   direction right|left|down|up   colorMode / styleMode / typeface
           connectorStyle elbow|straight|arc   title ...`,
  sequence: `MESSAGES   A > B: message    A --> B: reply (dashed)    A < B   A <> B
ACTORS     A [icon: user, color: blue]   order A, B, C
ACTIVATION activate A   deactivate A
BLOCKS     opt [label: if ok] { ... }
           loop [label: every minute] { ... }
           alt [label: yes] { ... } else [label: no] { ... }
           par [label: a] { ... } and [label: b] { ... }
           break [label: on error] { ... }
SETTINGS   autoNumber on|nested|off   title ...`,
  erd: `ENTITY     users [icon: user, color: blue] {
             id string pk
             teamId string fk
           }
RELATIONS  users.teamId > teams.id     (many-to-one)
           <  one-to-many    -  one-to-one    <>  many-to-many
           users > teams                (entity level)
           a.x > b.y: [color: green]
SETTINGS   notation chen|crows-foot   direction right|down`,
  bpmn: `POOL/LANE  Pool [color: blue] { Lane A { Task 1 } Lane B { Task 2 } }
NODES      Task [type: activity]  (default)
           Start [type: event]    Decide? [type: gateway]
LINKS      Task 1 > Task 2: label   (write links after pools)
SETTINGS   direction right|down   layout compact|sequential`,
};

export { allIconNames } from "./common";
