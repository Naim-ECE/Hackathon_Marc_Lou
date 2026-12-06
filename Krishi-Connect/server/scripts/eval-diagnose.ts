import fs from "fs";
import path from "path";
import { dataFile } from "../src/lib/dataPaths";
import { diagnoseBytes } from "../src/services/ai.service";
import { prisma } from "../src/lib/prisma";

const MIME: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png" };
const MAX_PER_CLASS = 5;
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

interface Stat {
  crop: string;
  key: string;
  tested: number;
  correct: number;
}

async function main(): Promise<void> {
  const root = dataFile("ai-eval");
  const jobs: { crop: string; key: string; file: string }[] = [];
  if (fs.existsSync(root)) {
    for (const crop of fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory())) {
      for (const cls of fs.readdirSync(path.join(root, crop.name), { withFileTypes: true }).filter((d) => d.isDirectory())) {
        const files = fs
          .readdirSync(path.join(root, crop.name, cls.name))
          .filter((f) => MIME[path.extname(f).toLowerCase()])
          .sort()
          .slice(0, MAX_PER_CLASS);
        for (const f of files) jobs.push({ crop: crop.name, key: cls.name, file: path.join(root, crop.name, cls.name, f) });
      }
    }
  }

  if (jobs.length === 0) {
    console.log(
      `No evaluation images found in ${root}.\nPopulate it as server/data/ai-eval/<cropSlug>/<conditionKey>/*.jpg (or .jpeg/.png), for example server/data/ai-eval/potato/late_blight/img1.jpg, then run npm run eval:diagnose again.`,
    );
    return;
  }

  const stats = new Map<string, Stat>();
  const wrong: { file: string; expected: string; predicted: string }[] = [];
  let lastCall = 0;

  for (const job of jobs) {
    const wait = 5000 - (Date.now() - lastCall);
    if (lastCall && wait > 0) await sleep(wait);
    lastCall = Date.now();

    const id = `${job.crop}/${job.key}`;
    const stat = stats.get(id) ?? { crop: job.crop, key: job.key, tested: 0, correct: 0 };
    stat.tested++;
    stats.set(id, stat);

    let predicted = "error";
    try {
      const bytes = fs.readFileSync(job.file);
      const result = await diagnoseBytes(bytes, MIME[path.extname(job.file).toLowerCase()], job.crop, null);
      predicted = result.supportedCrop ? result.likelyConditionKey : "unsupported-crop";
    } catch (err) {
      predicted = `error: ${err instanceof Error ? err.message : String(err)}`;
    }
    if (predicted === job.key) stat.correct++;
    else wrong.push({ file: path.relative(root, job.file), expected: job.key, predicted });
    console.log(`${predicted === job.key ? "OK  " : "MISS"} ${path.relative(root, job.file)} -> ${predicted}`);
  }

  console.log("\nPer-class results:");
  console.table(
    [...stats.values()].map((s) => ({
      crop: s.crop,
      class: s.key,
      tested: s.tested,
      correct: s.correct,
      accuracy: `${((s.correct / s.tested) * 100).toFixed(0)}%`,
    })),
  );
  if (wrong.length) {
    console.log("Wrong predictions:");
    console.table(wrong);
  }
  const tested = [...stats.values()].reduce((a, s) => a + s.tested, 0);
  const correct = [...stats.values()].reduce((a, s) => a + s.correct, 0);
  console.log(`Overall accuracy: ${correct}/${tested} = ${((correct / tested) * 100).toFixed(1)}%`);
}

main()
  .catch((err) => console.error("Evaluation stopped:", err instanceof Error ? err.message : err))
  .finally(() => {
    void prisma.$disconnect().finally(() => process.exit(0));
  });
