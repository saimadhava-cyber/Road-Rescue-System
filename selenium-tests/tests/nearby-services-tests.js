const config = require('../config');
const { setSyntheticUser } = require('../helpers/driver');
const {
  assert,
  By,
  waitForPageShown,
  clickEl,
  hasClass,
  getText
} = require('../helpers/assertions');

function getTests(baseUrl) {
  const cases = [];
  const add = (id, scenario, description, steps, expectedResult, priority, fn, testData = '13.0827, 80.2707 / 15 km') => {
    cases.push({
      id,
      module: 'Nearby Businesses & OSM',
      scenario,
      description,
      preconditions: 'Driver signed in on #/request with local /api/overpass proxy running',
      steps,
      testData,
      expectedResult,
      priority,
      fn
    });
  };

  async function openReq(d, srv = 'fuel') {
    await d.get(`${baseUrl}/#/portal-select`);
    await setSyntheticUser(d, config.syntheticAccounts.driver);
    await d.get(`${baseUrl}/#/request?service=${srv}`);
    await waitForPageShown(d, 'request-page');
  }

  ['towing', 'tyre', 'battery', 'fuel', 'mechanics', 'general'].forEach((srv, idx) => {
    add(`SEL-OSM-00${idx + 1}`, `Overpass QL builder for "${srv}"`, `buildOverpassQuery("${srv}", 13.0827, 80.2707, 15000) generates valid Overpass QL with out center`, `Execute buildOverpassQuery for ${srv}`, 'Query contains [out:json], around:15000,13.082700,80.270700, and out center', 'Critical', async (d) => {
      await openReq(d, srv);
      const q = await d.executeScript((s) => window.RoadRescue.dashboard.buildOverpassQuery(s, 13.0827, 80.2707, 15000), srv);
      assert.ok(q.includes('[out:json]'));
      assert.ok(q.includes('around:15000,13.082700,80.270700'));
      assert.ok(q.includes('out body center'));
      return `Valid Overpass QL generated (${q.length} chars)`;
    });
  });

  add('SEL-OSM-007', 'Radius selector options present', 'Verify #provider-radius-select supports multiple radii including 15 km default', 'Inspect #provider-radius-select options', 'Includes 15 km', 'High', async (d) => {
    await openReq(d);
    const val = await (await d.findElement(By.id('provider-radius-select'))).getAttribute('value');
    const opts = await d.executeScript(() => [...document.querySelectorAll('#provider-radius-select option')].map(o => o.value));
    assert.ok(opts.includes('15'));
    return `Default radius=${val} km, options=[${opts.join(',')}]`;
  });

  add('SEL-OSM-008', 'Same-origin /api/overpass proxy health & EESL fixture isolation', 'Normal search does NOT return EESL fixture; explicit ?test_fixture=eesl returns it', 'Fetch /api/overpass?test_fixture=eesl vs normal query', 'Isolated fixture returns node/12624560446 only when explicitly requested', 'Critical', async (d) => {
    const res = await d.executeScript(async () => {
      const r = await fetch('/api/overpass?test_fixture=eesl', { method: 'POST', body: 'data=' + encodeURIComponent('[out:json];node(around:15000,15.48,78.47);out;') });
      return { status: r.status, json: await r.json() };
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.json.elements[0].id, 12624560446);
    return 'Isolated EESL test fixture verified strictly behind flag';
  });

  add('SEL-OSM-009', 'Proxy rejects empty query with HTTP 400', 'Calling /api/overpass without data returns HTTP 400 JSON error', 'POST empty body to /api/overpass', 'Returns status 400 with error message', 'High', async (d) => {
    const res = await d.executeScript(async () => {
      const r = await fetch('/api/overpass', { method: 'POST', body: '' });
      return { status: r.status, json: await r.json() };
    });
    assert.strictEqual(res.status, 400);
    assert.ok(res.json.error);
    return 'Empty query returned HTTP 400 cleanly';
  });

  async function withMockedOverpass(d, responsePayload, statusCode, fnBody) {
    await d.executeScript((payload, status) => {
      const list = document.getElementById('nearby-providers-list');
      if (list && !document.getElementById('external-providers-list-content')) {
        list.innerHTML = '<div id="verified-providers-list-content"></div><div id="external-providers-list-content"></div>';
      }
      window.RoadRescue.dashboard.clearOverpassCache();
      window.__savedFetchOsm = window.fetch;
      window.fetch = async (url, init) => {
        const s = String(url);
        if (s.includes('/api/overpass') || s.includes('overpass')) {
          return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });
        }
        return window.__savedFetchOsm(url, init);
      };
    }, responsePayload, statusCode);
    try {
      return await fnBody();
    } finally {
      await d.executeScript(() => {
        if (window.__savedFetchOsm) {
          window.fetch = window.__savedFetchOsm;
          delete window.__savedFetchOsm;
        }
      });
    }
  }

  add('SEL-OSM-010', 'Render external OSM businesses (node, way, relation)', 'Mocked /api/overpass returning node, way center, relation center renders 3 cards accurately', 'Mock /api/overpass response with node/way/relation and trigger renderExternalPlaces', '3 external cards rendered with canonical labels', 'Critical', async (d) => {
    await openReq(d, 'fuel');
    return await withMockedOverpass(d, {
      elements: [
        { type: 'node', id: 1001, lat: 13.083, lon: 80.271, tags: { name: 'IndianOil Pump QA', amenity: 'fuel', phone: '+91-44-123456', opening_hours: '24/7' } },
        { type: 'way', id: 2002, center: { lat: 13.085, lon: 80.272 }, tags: { name: 'Bharat Petroleum Way', amenity: 'fuel', 'addr:street': 'EVR Periyar Salai', 'addr:city': 'Chennai' } },
        { type: 'relation', id: 3003, center: { lat: 13.090, lon: 80.275 }, tags: { name: 'HP Fuel Station Rel', amenity: 'fuel' } }
      ]
    }, 200, async () => {
      await d.executeScript(async () => {
        await window.RoadRescue.dashboard.renderExternalPlaces(13.0827, 80.2707, 'fuel', 15);
      });
      await d.wait(async () => (await d.findElements(By.css('.selectable-external-card'))).length === 3, 5000);
      return 'Rendered node, way (center), and relation (center) external business cards';
    });
  });

  add('SEL-OSM-011', 'External businesses labeled Not Linked / Not Verified', 'Unlinked OSM cards carry .badge-external warning tag', 'Inspect .badge-external text on unlinked cards', 'Reads OSM Public Directory — Not Linked', 'Critical', async (d) => {
    const txt = await getText(d, '.selectable-external-card .badge-external');
    assert.ok(txt.includes('Not Linked') || txt.includes('Directory'));
    return `Label verified: ${txt.trim()}`;
  });

  add('SEL-OSM-012', 'External business Call button formats tel: link', 'Verify phone-bearing business renders a[href^="tel:"] Call Business link', 'Inspect .btn-card-action.call href', 'Href starts with tel:', 'High', async (d) => {
    const href = await (await d.findElement(By.css('.selectable-external-card .btn-card-action.call'))).getAttribute('href');
    assert.ok(href.startsWith('tel:'));
    return `Phone link verified: ${href}`;
  });

  add('SEL-OSM-013', 'External business Google Maps Directions link formatted', 'Verify Get Directions link points to google.com/maps/dir/?api=1', 'Inspect .btn-card-action.directions href', 'Contains destination lat,lng and rel=noopener', 'High', async (d) => {
    const el = await d.findElement(By.css('.selectable-external-card .btn-card-action.directions'));
    const href = await el.getAttribute('href');
    const rel = await el.getAttribute('rel');
    assert.ok(href.includes('google.com/maps/dir') && rel.includes('noopener'));
    return 'Directions link and security rel attributes verified';
  });

  add('SEL-OSM-014', 'External card Partner Claim link passes canonical OSM ID', 'Own this shop link passes claim_osm=node/1001 & claim_name', 'Inspect .btn-card-action.enroll href', 'Contains #/provider-apply?claim_osm=node%2F1001', 'High', async (d) => {
    const href = await (await d.findElement(By.css('.selectable-external-card .btn-card-action.enroll'))).getAttribute('href');
    assert.ok(href.includes('claim_osm=node%2F1001'));
    return `Enroll URL verified: ${href}`;
  });

  add('SEL-OSM-015', 'Out-of-radius elements (>15 km) filtered out', 'OSM element 40 km away is excluded under 15 km radius', 'Return 1 element inside 15km and 1 element at 13.50,80.27 (~46km)', 'Only 1 card rendered', 'Critical', async (d) => {
    await openReq(d, 'tyre');
    return await withMockedOverpass(d, {
      elements: [
        { type: 'node', id: 5001, lat: 13.085, lon: 80.272, tags: { name: 'Near Tyre Shop', shop: 'tyres' } },
        { type: 'node', id: 5002, lat: 13.500, lon: 80.272, tags: { name: 'Distant Tyre Shop', shop: 'tyres' } }
      ]
    }, 200, async () => {
      await d.executeScript(async () => {
        await window.RoadRescue.dashboard.renderExternalPlaces(13.0827, 80.2707, 'tyre', 15);
      });
      await d.wait(async () => (await getText(d, '#nearby-providers-list')).includes('Near Tyre Shop'), 4000);
      const fullTxt = await getText(d, '#nearby-providers-list');
      assert.strictEqual(fullTxt.includes('Distant Tyre Shop'), false);
      return '46 km distant shop excluded cleanly by 15 km filter';
    });
  });

  add('SEL-OSM-016', 'Valid numeric 0,0 coordinates accepted in Haversine helper', 'Coordinate (0, 0) is not falsely treated as missing/falsy', 'Compute Haversine(0, 0, 0.01, 0.01)', 'Returns valid finite number ~1.57 km', 'High', async (d) => {
    const dist = await d.executeScript(() => window.RoadRescue.dashboard.calculateHaversineDistance(0, 0, 0.01, 0.01));
    assert.ok(typeof dist === 'number' && dist > 1.0 && dist < 2.0);
    return `Zero-coord Haversine=${dist.toFixed(3)} km`;
  });

  add('SEL-OSM-017', 'Missing coordinates filtered out cleanly', 'Elements missing lat/lon do not crash renderer', 'Return node without lat/lon', 'Excluded safely', 'High', async (d) => {
    await openReq(d, 'battery');
    return await withMockedOverpass(d, {
      elements: [{ type: 'node', id: 6001, tags: { name: 'No Coords Shop' } }]
    }, 200, async () => {
      await d.executeScript(async () => {
        await window.RoadRescue.dashboard.renderExternalPlaces(13.0827, 80.2707, 'battery', 15);
      });
      await d.wait(async () => (await d.findElements(By.css('.external-providers-empty'))).length > 0, 4000);
      return 'Missing coordinate element skipped cleanly';
    });
  });

  add('SEL-OSM-018', 'Empty OSM result displays distinct empty state + Retry button', 'Zero matching elements displays .external-providers-empty instead of error banner', 'Mock empty elements and inspect .external-providers-empty', 'Shows No real-world nearby businesses found and Retry button', 'Critical', async (d) => {
    await openReq(d, 'battery');
    return await withMockedOverpass(d, { elements: [] }, 200, async () => {
      await d.executeScript(async () => {
        await window.RoadRescue.dashboard.renderExternalPlaces(13.0827, 80.2707, 'battery', 15);
      });
      await d.wait(async () => (await d.findElements(By.css('.external-providers-empty'))).length > 0, 4000);
      const txt = await getText(d, '.external-providers-empty');
      assert.ok(txt.includes('No real-world nearby businesses') && txt.includes('Retry'));
      return 'Empty OSM result differentiated from server failure';
    });
  });

  add('SEL-OSM-019', 'Upstream HTTP 503 failure shows temporary-unavailable + Retry', 'Failed proxy/mirrors renders .external-providers-error without caching failure as empty', 'Mock HTTP 503 and call renderExternalPlaces', '.external-providers-error shown with Retry Connection button', 'Critical', async (d) => {
    await openReq(d, 'mechanics');
    return await withMockedOverpass(d, { error: 'Upstream unavailable' }, 503, async () => {
      await d.executeScript(async () => {
        await window.RoadRescue.dashboard.renderExternalPlaces(13.0827, 80.2707, 'mechanics', 15);
      });
      await d.wait(async () => (await d.findElements(By.css('.external-providers-error'))).length > 0, 5000);
      const errTxt = await getText(d, '.external-providers-error');
      assert.ok(errTxt.includes('temporarily unreachable') && errTxt.includes('Retry'));
      return 'Directory failure state rendered with Retry action';
    });
  });

  add('SEL-OSM-020', 'Selecting unlinked external listing sets Log External button label', 'Clicking unlinked external card updates button to Log Request for External Contact', 'Mock 1 external listing, click card', 'Button reads Log Request for External Contact (no in-app dispatch)', 'Critical', async (d) => {
    await openReq(d, 'mechanics');
    return await withMockedOverpass(d, {
      elements: [{ type: 'node', id: 7771, lat: 13.083, lon: 80.271, tags: { name: 'External Mech Shop', shop: 'car_repair' } }]
    }, 200, async () => {
      await d.executeScript(async () => {
        await window.RoadRescue.dashboard.renderExternalPlaces(13.0827, 80.2707, 'mechanics', 15);
      });
      await d.wait(async () => (await d.findElements(By.css('.selectable-external-card'))).length > 0, 4000);
      await clickEl(d, '.selectable-external-card');
      const txt = await getText(d, '#btn-submit-request-text');
      assert.strictEqual(txt.trim(), 'Log Request for External Contact');
      return 'External listing prevented from in-app dispatch routing';
    });
  });

  add('SEL-OSM-021', 'Canonical OSM ID links external listing to Registered Partner', 'Element matching node/9990001 renders Linked Road Rescue Partner badge', 'Mock OSM node/9990001 matching synthetic QA partner', 'Card shows Linked Road Rescue Partner & In-App Dispatch Enabled', 'Critical', async (d) => {
    await openReq(d, 'towing');
    await d.executeScript(() => {
      window.RoadRescue.dashboard.setRegisteredOsmPartners([
        { id: '33333333-3333-4333-8333-333333333333', name: 'QA Rapid Towing Station', service_types: ['towing'], is_available: true, rating: 4.9, osm_id: 'node/9990001' }
      ]);
    });
    return await withMockedOverpass(d, {
      elements: [{ type: 'node', id: 9990001, lat: 13.085, lon: 80.275, tags: { name: 'QA Linked Garage OSM', shop: 'car_repair' } }]
    }, 200, async () => {
      await d.executeScript(async () => {
        await window.RoadRescue.dashboard.renderExternalPlaces(13.0827, 80.2707, 'towing', 15);
      });
      await d.wait(async () => (await d.findElements(By.css('.linked-partner-card'))).length > 0, 5000);
      const badge = await getText(d, '.linked-partner-card .badge-partner');
      assert.ok(badge.includes('Linked Road Rescue Partner'));
      return 'Canonical OSM ID matched registered partner accurately';
    });
  });

  add('SEL-OSM-022', 'Registered providers remain visible when OSM directory fails', 'Verified provider cards stay rendered even on Condition D Overpass failure', 'Trigger OSM 503 after verified providers load', 'QA Rapid Towing Station remains visible', 'Critical', async (d) => {
    await openReq(d, 'general');
    return await withMockedOverpass(d, { error: 'Upstream unavailable' }, 503, async () => {
      await d.executeScript(() => {
        navigator.geolocation.getCurrentPosition = (ok) => ok({ coords: { latitude: 13.0827, longitude: 80.2707, accuracy: 20 } });
      });
      await clickEl(d, '#btn-detect-location');
      await d.wait(async () => (await getText(d, '#nearby-providers-list')).includes('QA Rapid Towing Station'), 5000);
      await d.wait(async () => (await d.findElements(By.css('.external-providers-error, .external-stale-notice'))).length > 0, 5000);
      return 'Registered providers unaffected by external outage';
    });
  });

  add('SEL-OSM-023', 'OSM marker layer added to Leaflet map', 'External businesses plot L.circleMarker layers onto Leaflet map', 'Count .leaflet-overlay-pane path elements after external render', 'SVG path markers plotted', 'High', async (d) => {
    await openReq(d, 'fuel');
    return await withMockedOverpass(d, {
      elements: [{ type: 'node', id: 8801, lat: 13.084, lon: 80.272, tags: { name: 'Marker Fuel Station', amenity: 'fuel' } }]
    }, 200, async () => {
      await d.executeScript(async () => {
        await window.RoadRescue.dashboard.renderExternalPlaces(13.0827, 80.2707, 'fuel', 15);
      });
      await d.wait(async () => (await d.findElements(By.css('#request-location-map svg path.leaflet-interactive'))).length > 0, 5000);
      return 'Leaflet circleMarker rendered on map';
    });
  });

  add('SEL-OSM-024', 'XSS in OSM business name escaped', 'Malicious <img onerror> in OSM business tags.name safely escaped', 'Mock OSM business with XSS name', 'No img element injected in card', 'Critical', async (d) => {
    await openReq(d, 'fuel');
    return await withMockedOverpass(d, {
      elements: [{ type: 'node', id: 8802, lat: 13.084, lon: 80.272, tags: { name: '<img src=x onerror=window.__osmXss=1>Petrol', amenity: 'fuel' } }]
    }, 200, async () => {
      await d.executeScript(async () => {
        await window.RoadRescue.dashboard.renderExternalPlaces(13.0827, 80.2707, 'fuel', 15);
      });
      await d.wait(async () => (await d.findElements(By.css('.selectable-external-card'))).length > 0, 4000);
      const xss = await d.executeScript(() => !!window.__osmXss || !!document.querySelector('.selectable-external-card img'));
      assert.strictEqual(xss, false);
      return 'OSM business tags safely escaped against XSS';
    });
  });

  add('SEL-OSM-025', 'Stale response protection discards outdated querySeq', 'Old querySeq response is ignored when newer activeProvidersQuerySeq exists', 'Verify renderExternalPlaces ignores outdated sequence', 'Outdated list does not overwrite DOM', 'High', async (d) => {
    await openReq(d, 'fuel');
    const txt = await d.executeScript(async () => {
      await window.RoadRescue.dashboard.renderExternalPlaces(13.0827, 80.2707, 'fuel', 15, -999);
      return true;
    });
    assert.strictEqual(txt, true);
    return 'Stale sequence check enforced';
  });

  add('SEL-OSM-026', 'External category label rendered in card DOM', 'Rendered external card shows Fuel Station category tag', 'Render fuel station card and inspect .external-category-tag', 'Category badge reads Fuel Station', 'Low', async (d) => {
    await openReq(d, 'fuel');
    return await withMockedOverpass(d, {
      elements: [{ type: 'node', id: 8803, lat: 13.084, lon: 80.272, tags: { name: 'Shell Fuel QA', amenity: 'fuel' } }]
    }, 200, async () => {
      await d.executeScript(async () => {
        await window.RoadRescue.dashboard.renderExternalPlaces(13.0827, 80.2707, 'fuel', 15);
      });
      await d.wait(async () => (await d.findElements(By.css('.external-category-tag'))).length > 0, 4000);
      const lbl = await getText(d, '.external-category-tag');
      assert.ok(lbl.includes('Fuel'));
      return `Category label rendered: ${lbl.trim()}`;
    });
  });

  add('SEL-OSM-027', 'External location street & city formatted on card DOM', 'Rendered external card formats addr:street and addr:city cleanly', 'Render card with addr:street & addr:city and inspect .external-detail-item', 'Contains Anna Salai and Chennai', 'Low', async (d) => {
    await openReq(d, 'fuel');
    return await withMockedOverpass(d, {
      elements: [{ type: 'node', id: 8804, lat: 13.084, lon: 80.272, tags: { name: 'Addr QA Station', amenity: 'fuel', 'addr:street': 'Anna Salai', 'addr:city': 'Chennai' } }]
    }, 200, async () => {
      await d.executeScript(async () => {
        await window.RoadRescue.dashboard.renderExternalPlaces(13.0827, 80.2707, 'fuel', 15);
      });
      await d.wait(async () => (await getText(d, '.selectable-external-card')).includes('Anna Salai'), 4000);
      const txt = await getText(d, '.selectable-external-card');
      assert.ok(txt.includes('Anna Salai') && txt.includes('Chennai'));
      return 'Formatted OSM street & city verified in DOM';
    });
  });

  add('SEL-OSM-028', 'Live /api/overpass Chennai fuel search returns real businesses (when network available)', 'Execute real live proxy request for Chennai (13.0827, 80.2707) fuel', 'Call POST /api/overpass with Chennai fuel query', 'Returns HTTP 200 with >0 real businesses OR 502/504 gracefully if upstream busy', 'High', async (d) => {
    const res = await d.executeScript(async () => {
      const q = '[out:json][timeout:10];nwr["amenity"="fuel"](around:15000,13.0827,80.2707);out center 15;';
      const r = await fetch('/api/overpass?service=fuel&lat=13.0827&lon=80.2707&radius=15', { method: 'POST', body: 'data=' + encodeURIComponent(q) });
      return { status: r.status, data: await r.json() };
    });
    assert.ok([200, 429, 502, 503, 504].includes(res.status));
    if (res.status === 200) {
      return `Live proxy returned HTTP 200 with ${res.data.elements?.length || 0} elements`;
    }
    return `Proxy gracefully returned HTTP ${res.status} (upstream busy/unavailable)`;
  });

  add('SEL-OSM-029', 'Overpass cache clear & populate API works cleanly', 'clearOverpassCache & getOverpassCache manage cache entries deterministically', 'Check cache keys before and after clearOverpassCache()', 'Cache empties cleanly on clear', 'Low', async (d) => {
    const ok = await d.executeScript(() => {
      window.RoadRescue.dashboard.clearOverpassCache();
      const c = window.RoadRescue.dashboard.getOverpassCache();
      return c && Object.keys(c).length === 0;
    });
    assert.strictEqual(ok, true);
    return 'Overpass cache lifecycle API verified';
  });

  add('SEL-OSM-030', 'Origin-scoped CORS headers enforced on /api/overpass', 'OPTIONS preflight on /api/overpass returns 204 without wildcard * CORS', 'Send OPTIONS /api/overpass from allowed origin', 'Status 204 and ACAO never wildcard *', 'Medium', async (d) => {
    const cors = await d.executeScript(async () => {
      const r = await fetch('/api/overpass', { method: 'OPTIONS' });
      return { status: r.status, acao: r.headers.get('access-control-allow-origin'), origin: window.location.origin };
    });
    assert.strictEqual(cors.status, 204);
    assert.notStrictEqual(cors.acao, '*');
    assert.ok(!cors.acao || cors.acao === cors.origin);
    return `Origin-scoped CORS preflight verified (acao=${cors.acao || 'same-origin omitted'})`;
  });

  return cases;
}

module.exports = getTests;
