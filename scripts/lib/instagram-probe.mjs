import {probeFailureReason} from './probe-failure.mjs';
import {profileRecords} from './profile-records.mjs';
import {readApify} from './apify-read.mjs';
export function probePlan(raw) {
  const u = new URL(raw);
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    !["instagram.com", "www.instagram.com"].includes(u.hostname) ||
    !/^\/p\/[A-Za-z0-9_-]+\/?$/.test(u.pathname)
  )
    throw Error("公開Instagram投稿URLを指定してください");
  const url = `https://www.instagram.com${u.pathname.replace(/\/?$/, "/")}`;
  return {
    url,
    shortcode: u.pathname.split("/")[2],
    budgetYen: 300,
    maxChargeUsd: 0.1,
    conversionCeiling: 200,
    feesMultiplier: 1.5,
    steps: [
      {
        key: "post",
        actor: "apify/instagram-scraper",
        limit: 1,
        cap: 0.01,
        input: {
          directUrls: [url],
          resultsType: "details",
          resultsLimit: 1,
          addParentData: false,
        },
      },
      {
        key: "comments",
        actor: "apify/instagram-comment-scraper",
        limit: 20,
        cap: 0.09,
        input: {
          directUrls: [url],
          resultsLimit: 20,
          includeNestedComments: false,
        },
      },
    ],
  };
}
export function validatePricing(actor, step, now = Date.now()) {
  const info = (actor.pricingInfos ?? [])
    .filter((p) => Date.parse(p.startedAt) <= now)
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))[0];
  if (
    info?.pricingModel !== "PAY_PER_EVENT" ||
    Number(info.minimalMaxTotalChargeUsd ?? 0) > step.cap
  )
    throw Error("料金方式または課金上限の最低設定額が変わったため停止");
  const entries = info.pricingPerEvent?.actorChargeEvents ?? {};
  if(step.key==='likes'){
    const ceilings={'apify-actor-start':0.0005,processing:0.001,result:0.0013};
    if(step.actor!=='lance_api/instagram-likers-scraper'||Object.keys(entries).length!==3||Object.keys(ceilings).some(key=>!Object.hasOwn(entries,key)))throw Error('LIKERS_PRICING_CHANGED');
    let total=0;
    for(const [key,ceiling]of Object.entries(ceilings)){
      const event=entries[key];
      const values=event.eventPriceUsd!==undefined?[event.eventPriceUsd]:Object.values(event.eventTieredPricingUsd??{}).map(value=>value.tieredEventPriceUsd);
      if(!values.length||values.some(value=>!Number.isFinite(value)||value<0||value>ceiling))throw Error('LIKERS_PRICING_CHANGED');
      total+=Math.max(...values)*(key==='result'?step.limit:1);
    }
    if(total>step.cap)throw Error('LIKERS_BUDGET_EXCEEDED');
    return info;
  }
  const profileOnly = step.key === "profiles" && step.input?.includeAboutSection === false;
  const keys = Object.keys(entries);
  if (profileOnly && (keys.length !== 2 || !keys.includes("profile") || !keys.includes("about-account")))
    throw Error("プロフィールの課金項目が既知の仕様と一致しません");
  const events = profileOnly ? [entries.profile] : Object.values(entries);
  if (events.length !== 1) throw Error("追加課金項目があるため停止");
  const prices = events.flatMap((e) =>
    e.eventPriceUsd !== undefined
      ? [e.eventPriceUsd]
      : Object.values(e.eventTieredPricingUsd ?? {}).map(
          (t) => t.tieredEventPriceUsd,
        ),
  );
  if (
    !prices.length ||
    prices.some((n) => !Number.isFinite(n) || n < 0) ||
    Math.max(...prices) * step.limit > step.cap
  )
    throw Error("取得予定件数の費用が予約枠に収まりません");
  return info;
}
export function validateBuild(build, step) {
  const schema = JSON.parse(build.inputSchema ?? "{}");
  const props = schema.properties ?? {};
  if(step.key==='likes'){
    const fields=build.actorDefinition?.storages?.dataset?.fields?.properties??{};
    if(step.actor!=='lance_api/instagram-likers-scraper'||build.buildNumber!=='1.0.27'||props.posts?.type!=='array'||props.resultsLimit?.type!=='integer'||props.resultsLimit.minimum!==1||props.resultsLimit.maximum!==1000||fields.userId?.type!=='string'||fields.sourceShortcode?.type!=='string'||!Array.isArray(fields.username?.type)||!fields.username.type.includes('string')||step.input.posts?.length!==1||step.input.resultsLimit!==step.limit||![20,180,1000].includes(step.limit))throw Error('LIKERS_BUILD_REVIEW_REQUIRED');
    return build.buildNumber;
  }
  if (
    (step.key === "profiles" ? (!props.usernames || props.includeAboutSection?.type !== "boolean" || step.input?.includeAboutSection !== false) : !props.directUrls) ||
    (step.key !== "profiles" && !props.resultsLimit) ||
    (step.key === "post" && !props.resultsType?.enum?.includes("details")) ||
    (step.key === "comments" && !props.includeNestedComments)
  )
    throw Error("Actor入力仕様が変わったため停止");
  return build.buildNumber;
}
export function summarize(items, key) {
  if(key==='likes'){
    if(items.some(row=>typeof row.userId!=='string'||!/^\d{1,40}$/.test(row.userId)||(row.username!==null&&(typeof row.username!=='string'||!/^[A-Za-z0-9_.]{1,30}$/.test(row.username)))||typeof row.sourceShortcode!=='string'||row.error))throw Error('LIKERS_OUTPUT_INVALID');
    if(new Set(items.map(row=>row.userId)).size!==items.length)throw Error('LIKERS_DUPLICATE_OUTPUT');
    return {likerRecords:items.length};
  }
  if (key === "profiles") {
    if (items.some(p => !p.username || p.error)) throw Error("プロフィール出力形式が不正です");
    return {profileRecords:items.length};
  }
  if (key === "post") {
    const p = items[0];
    if (
      !p ||
      p.error ||
      p.errorDescription ||
      !p.id ||
      !Number.isFinite(p.likesCount) ||
      !Number.isFinite(p.commentsCount)
    )
      throw Error("投稿情報を正常取得できませんでした");
    return {
      postRecords: 1,
      displayedLikes: p.likesCount,
      displayedComments: p.commentsCount,
    };
  }
  if (
    items.some(
      (p) =>
        p.error ||
        p.errorDescription ||
        !p.id ||
        typeof p.text !== "string" ||
        (!p.ownerUsername && !p.ownerId && !p.owner?.username),
    )
  )
    throw Error("コメント出力が正常な形式ではありません");
  return {
    commentRecords: items.length,
    uniqueCommenters: new Set(
      items.map(
        (p) => p.ownerId ?? p.owner?.id ?? p.ownerUsername ?? p.owner?.username,
      ),
    ).size,
  };
}
export async function executeProbe(client, plan, journal, save, onItems, checkActive = async () => {}) {
  if (
    plan.maxChargeUsd * plan.conversionCeiling * plan.feesMultiplier >
    plan.budgetYen
  )
    throw Error("円換算の予算超過");
  // Inspect BOTH actors before starting any paid operation.
  const prepared = [];
  for (const step of plan.steps) {
    const actor = await readApify(()=>client.actor(step.actor).get());
    if (!actor) throw Error("Actorを確認できません");
    validatePricing(actor, step);
    const build = await readApify(async()=> (await client.actor(step.actor).defaultBuild()).get());
    if (!build) throw Error("Buildを確認できません");
    prepared.push({ ...step, build: validateBuild(build, step) });
  }
  journal.status = "ready";
  await save();
  for (const step of prepared) {
    const entry = {
      key: step.key,
      actor: step.actor,
      build: step.build,
      status: "starting",
      phase: "starting",
      capUsd: step.cap,
    };
    journal.runs.push(entry);
    await save();
    try {
      await checkActive();
    } catch (error) {
      // No start was sent. Discard only this unsent intent before unwinding.
      journal.runs.pop();
      await save();
      throw error;
    }
    // Start is intentionally not retried. An ambiguous network failure requires console inspection.
    let run;
    try {
      run = await client
        .actor(step.actor)
        .start(step.input, {
          build: step.build,
          maxTotalChargeUsd: step.cap,
          timeout: 120,
          memory: 512,
        });
      entry.runId = run.id;
      entry.status = run.status;
      entry.phase = "waiting";
      await save();
      const deadline = Date.now() + 180000;
      while (
        !["SUCCEEDED", "FAILED", "ABORTED", "TIMED-OUT"].includes(run.status) &&
        Date.now() < deadline
      ) {
        await checkActive();
        run = await readApify(()=>client.run(run.id).waitForFinish({ waitSecs: 10 }));
        if (!run) throw Error("実行状態を確認できません");
      }
      entry.status=run.status;
      if(Number.isFinite(run.usageTotalUsd)&&run.usageTotalUsd>=0)entry.costUsd=run.usageTotalUsd;
      await save();
      if (run.status !== "SUCCEEDED") throw Error("Actorが成功しませんでした");
      if (
        run.pricingInfo?.pricingModel !== "PAY_PER_EVENT" ||
        !Number.isFinite(run.usageTotalUsd) ||
        run.usageTotalUsd > step.cap
      )
        throw Error("課金方式・実績が予約枠と一致しません");
      entry.costUsd = run.usageTotalUsd;
      entry.phase="reading";await save();
      if(step.key==='profiles'&&step.limit>40){
        // Profile datasets include large image/post metadata. Read at most the
        // old small-run count into memory; onItems persists only bounded text.
        let offset=0,total;
        const seen=new Set(),requested=new Set(step.input.usernames.map(name=>name.toLowerCase()));
        do{
          const limit=Math.min(20,step.limit-offset);
          const page=await readApify(()=>client.dataset(run.defaultDatasetId).listItems({offset,limit,clean:true}));
          if(!Number.isInteger(page.total)||page.total<0||page.total>step.limit)throw Error("取得件数が上限を超えたため停止");
          if((total!==undefined&&page.total!==total)||!Array.isArray(page.items)||page.items.length>limit||offset+page.items.length>page.total||(!page.items.length&&offset<page.total))throw Error('PROFILE_PAGINATION_INVALID');
          total=page.total;entry.datasetTotal=total;
          const profiles=profileRecords(page.items,step.input.usernames,{complete:false});
          for(const item of profiles.items){const name=item.username;if(!requested.has(name)||seen.has(name))throw Error('PROFILE_PAGINATION_INVALID');seen.add(name);}
          entry.phase="saving";await save();
          if(onItems)await onItems(step.key,profiles.items);
          offset+=page.items.length;
          entry.summary={profileRecords:offset};entry.phase="reading";await save();
        }while(offset<total);
      }else{
        const page=await readApify(()=>client.dataset(run.defaultDatasetId).listItems({limit:step.limit+1,clean:true}));
        if(page.total>step.limit||page.items.length>step.limit)throw Error("取得件数が上限を超えたため停止");
        entry.datasetTotal=page.total;
        const profiles=step.key==='profiles'?profileRecords(page.items,step.input.usernames):null;
        entry.summary=profiles?profiles.summary:summarize(page.items,step.key);
        if(step.key==='likes'&&page.items.some(row=>row.sourceShortcode!==new URL(step.input.posts[0]).pathname.split('/')[2]))throw Error('LIKERS_SOURCE_MISMATCH');
        entry.phase="saving";await save();
        if(onItems)await onItems(step.key,profiles?profiles.items:page.items);
      }
      entry.status="verified";entry.phase="verified";
    } catch(error){
      entry.failureReason=probeFailureReason(error);await save();
      throw error;
    } finally {
      if (!run) {
        entry.status = "start_unknown";
        journal.status = "manual_check_required";
        await save();
      } else if(entry.status!=='verified'&&(step.key==='profiles'&&['reading','saving'].includes(entry.phase)||['waiting','reading','saving'].includes(entry.phase)&&['PROVIDER_HTTP_502','PROVIDER_HTTP_503','PROVIDER_HTTP_504'].includes(entry.failureReason))){
        // Keep the only copy after a failed commit or an exhausted transient
        // read. The original start retains its timeout/cap; never start again.
        entry.cleanup='retained_for_recovery';journal.status='manual_check_required';await save();
      } else {
        entry.cleanup = "pending";
        await save();
        try {
          const latest = await readApify(()=>client.run(run.id).get());
          if (!latest) throw Error("実行状態不明");
          if (
            !["SUCCEEDED", "FAILED", "ABORTED", "TIMED-OUT"].includes(
              latest.status,
            )
          )
            await client.run(run.id).abort();
          const stopped = await readApify(()=>client.run(run.id).waitForFinish({ waitSecs: 10 }));
          if (
            !stopped ||
            !["SUCCEEDED", "FAILED", "ABORTED", "TIMED-OUT"].includes(
              stopped.status,
            )
          )
            throw Error("停止未確認");
          if (entry.phase === 'waiting' && Number.isFinite(stopped.usageTotalUsd) && stopped.usageTotalUsd >= 0)
            entry.costUsd = stopped.usageTotalUsd;
          for (const [store, id] of [
            ["dataset", stopped.defaultDatasetId],
            ["keyValueStore", stopped.defaultKeyValueStoreId],
            ["requestQueue", stopped.defaultRequestQueueId],
          ])
            if (id) await client[store](id).delete();
          await client.run(run.id).delete();
          entry.cleanup = "deleted";
          await save();
        } catch {
          entry.cleanup = "manual_cleanup_required";
          journal.status = "manual_check_required";
          await save();
          throw Error(
            "停止または外部保存先の削除を確認できません。Apify Consoleで確認してください",
          );
        }
      }
    }
  }
  journal.status = "completed";
  await save();
}
