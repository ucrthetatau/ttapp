import { app } from "./app.ts";
import { assertVotePrivacy } from "./common/permissions.ts";

assertVotePrivacy();

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => {
  console.log(`Backend running on http://localhost:${port}`);
});
