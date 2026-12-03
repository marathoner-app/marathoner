import { createRoot } from "react-dom/client";
import ReturnWeekRehearsal from "../../src/components/ReturnWeekRehearsal";
import { evaluateReturnWeek } from "../../src/domain/training/returnWeek";
import ReviewedWeekExample from "./ReviewedWeekExample";
import "../../src/index.css";

const root = document.getElementById("root");
if (root) createRoot(root).render(
  <ReviewedWeekExample evaluate={evaluateReturnWeek}>
    {(today, client) => <ReturnWeekRehearsal today={today} client={client} />}
  </ReviewedWeekExample>,
);
