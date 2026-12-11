import { createRoot } from "react-dom/client";
import InternalFourDayPlanRehearsal from "../../src/components/InternalFourDayPlanRehearsal";
import "../../src/index.css";

const root = document.getElementById("root");
if (!root) throw new Error("Four-day plan preview root was not found.");

createRoot(root).render(<InternalFourDayPlanRehearsal fromPlan />);
