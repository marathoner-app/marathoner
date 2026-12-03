import { createRoot } from "react-dom/client";
import TwoDayFoundationRehearsal from "../../src/components/TwoDayFoundationRehearsal";
import { evaluateTwoDayFoundation } from "../../src/domain/training/twoDayFoundation";
import ReviewedWeekExample from "./ReviewedWeekExample";
import "../../src/index.css";

const root = document.getElementById("root");
if (root) createRoot(root).render(
  <ReviewedWeekExample evaluate={evaluateTwoDayFoundation}>
    {(today, client) => <TwoDayFoundationRehearsal today={today} client={client} />}
  </ReviewedWeekExample>,
);
