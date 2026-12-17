import { Actor, log } from 'apify';

const API_URL = 'https://clinicaltrials.gov/api/v2/studies';

function cleanText(value, maxLen = 0) {
    if (value === null || value === undefined) return '';
    const cleaned = String(value).replace(/\s+/g, ' ').trim();
    if (maxLen > 0 && cleaned.length > maxLen) {
        return `${cleaned.slice(0, maxLen - 1).trim()}…`;
    }
    return cleaned;
}

function normalizeStudy(study) {
    const p = study?.protocolSection || {};
    const idMod = p.identificationModule || {};
    const statusMod = p.statusModule || {};
    const sponsorMod = p.sponsorCollaboratorsModule || {};
    const designMod = p.designModule || {};
    const condMod = p.conditionsModule || {};
    const armsMod = p.armsInterventionsModule || {};
    const locMod = p.contactsLocationsModule || {};
    const descMod = p.descriptionModule || {};

    const nctId = cleanText(idMod.nctId) || 'N/A';
    const phases = Array.isArray(designMod.phases) && designMod.phases.length > 0
        ? designMod.phases.join(', ')
        : 'N/A';
    const conditionsArr = Array.isArray(condMod.conditions) ? condMod.conditions : [];
    const interventionsArr = Array.isArray(armsMod.interventions)
        ? armsMod.interventions.map((i) => [cleanText(i.type), cleanText(i.name)].filter(Boolean).join(': '))
        : [];
    const locationsArr = Array.isArray(locMod.locations) ? locMod.locations : [];
    const firstLoc = locationsArr[0] || {};
    const primaryLocation = [cleanText(firstLoc.city), cleanText(firstLoc.state), cleanText(firstLoc.country)]
        .filter(Boolean)
        .join(', ') || 'Not specified';

    const enrollmentNum = Number(designMod?.enrollmentInfo?.count);

    return {
        nctId,
        title: cleanText(idMod.briefTitle || idMod.officialTitle, 280) || 'Untitled Study',
        acronym: cleanText(idMod.acronym) || null,
        sponsor: cleanText(sponsorMod?.leadSponsor?.name || idMod?.organization?.fullName) || 'Unknown Sponsor',
        sponsorClass: cleanText(sponsorMod?.leadSponsor?.class) || null,
        status: cleanText(statusMod.overallStatus) || 'UNKNOWN',
        studyType: cleanText(designMod.studyType) || 'N/A',
        phase: phases,
        conditions: conditionsArr.slice(0, 5).join('; ') || 'Not specified',
        interventions: interventionsArr.slice(0, 5).join('; ') || 'Not specified',
        enrollment: Number.isFinite(enrollmentNum) ? enrollmentNum : 0,
        startDate: cleanText(statusMod?.startDateStruct?.date) || null,
        primaryCompletionDate: cleanText(statusMod?.primaryCompletionDateStruct?.date) || null,
        lastUpdatePosted: cleanText(statusMod?.lastUpdatePostDateStruct?.date) || null,
        locationCount: locationsArr.length,
        primaryLocation,
        briefSummary: cleanText(descMod.briefSummary, 500) || null,
        studyUrl: nctId !== 'N/A'
            ? `https://clinicaltrials.gov/study/${encodeURIComponent(nctId)}`
            : 'https://clinicaltrials.gov/',
        scrapedAt: new Date().toISOString(),
    };
}

async function fetchJsonWithRetry(url, maxRetries = 3) {
    let lastError = null;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            const response = await fetch(url, {
                method: 'GET',
                headers: {
                    Accept: 'application/json',
                    'User-Agent': 'b2bdataforge-clinicaltrials-mcp/0.1 (+https://apify.com/b2bdataforge)',
                },
            });

            if (response.status === 429 || response.status >= 500) {
                const waitMs = 1000 * attempt * attempt;
                log.warning(`ClinicalTrials.gov returned HTTP ${response.status}. Retrying in ${waitMs}ms (${attempt}/${maxRetries}).`);
                await new Promise((r) => setTimeout(r, waitMs));
                continue;
            }

            if (!response.ok) {
                const text = await response.text().catch(() => '');
                throw new Error(`ClinicalTrials API HTTP ${response.status}: ${text.slice(0, 400)}`);
            }

            return await response.json();
        } catch (err) {
            lastError = err;
            if (attempt < maxRetries) {
                const waitMs = 800 * attempt;
                log.warning(`Network error (${attempt}/${maxRetries}): ${err.message}. Retrying in ${waitMs}ms.`);
                await new Promise((r) => setTimeout(r, waitMs));
            }
        }
    }
    throw lastError || new Error('Failed to fetch from ClinicalTrials.gov API v2 after retries.');
}

await Actor.init();

const startedAt = Date.now();
const input = (await Actor.getInput()) || {};

const condition = cleanText(input.condition);
const intervention = cleanText(input.intervention);
const sponsor = cleanText(input.sponsor);
const searchQuery = cleanText(input.searchQuery);
const location = cleanText(input.location);
const status = cleanText(input.status) || 'RECRUITING';
const maxItems = Math.min(Math.max(Number(input.maxItems) || 50, 1), 5000);

log.info('Starting ClinicalTrials.gov API v2 extraction.', {
    condition: condition || null,
    intervention: intervention || null,
    sponsor: sponsor || null,
    searchQuery: searchQuery || null,
    location: location || null,
    status,
    maxItems,
});

let pageToken = null;
let totalSaved = 0;
let totalAvailable = 0;
let requestsMade = 0;
const seenNctIds = new Set();

while (totalSaved < maxItems) {
    const remaining = maxItems - totalSaved;
    const pageSize = Math.min(100, remaining);

    const params = new URLSearchParams();
    params.set('format', 'json');
    params.set('pageSize', String(pageSize));
    if (requestsMade === 0) {
        params.set('countTotal', 'true');
    }
    if (condition) params.set('query.cond', condition);
    if (intervention) params.set('query.intr', intervention);
    if (sponsor) params.set('query.spons', sponsor);
    if (searchQuery) params.set('query.term', searchQuery);
    if (location) params.set('query.locn', location);
    if (status && status !== 'ALL') params.set('filter.overallStatus', status);
    if (pageToken) params.set('pageToken', pageToken);

    const requestUrl = `${API_URL}?${params.toString()}`;
    requestsMade += 1;

    const data = await fetchJsonWithRetry(requestUrl);
    if (typeof data?.totalCount === 'number') {
        totalAvailable = data.totalCount;
    }

    const studies = Array.isArray(data?.studies) ? data.studies : [];
    if (studies.length === 0) {
        break;
    }

    const batch = [];
    for (const study of studies) {
        if (totalSaved + batch.length >= maxItems) break;
        const normalized = normalizeStudy(study);
        if (seenNctIds.has(normalized.nctId)) continue;
        seenNctIds.add(normalized.nctId);
        batch.push(normalized);
    }

    if (batch.length > 0) {
        await Actor.pushData(batch);
        totalSaved += batch.length;
    }

    pageToken = data?.nextPageToken || null;
    if (!pageToken) {
        break;
    }
}

const metrics = {
    itemsSaved: totalSaved,
    totalMatchingStudies: totalAvailable,
    requestsMade,
    durationMs: Date.now() - startedAt,
    filtersApplied: {
        condition: condition || null,
        intervention: intervention || null,
        sponsor: sponsor || null,
        searchQuery: searchQuery || null,
        location: location || null,
        status,
    },
};

await Actor.setValue('RUN_METRICS', metrics);
log.info('ClinicalTrials.gov extraction completed.', metrics);

await Actor.exit();
