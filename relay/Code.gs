/**
 * Optional 100% Free Google Apps Script CORS Relay for EnrootOne
 * Deploy at https://script.google.com -> Deploy -> New deployment -> Web app (Anyone).
 * Supports:
 *   ?action=rss&url=<RSS_URL>
 *   ?action=enrich&url=<ARTICLE_URL>  (1 call returns image dataUrl + article paragraphs)
 *   ?action=ogimage&url=<ARTICLE_URL> (alias for enrich)
 */
var ALLOWED_HOSTS = {
  'telugu.abplive.com': true,
  '10tv.in': true,
  'www.ntnews.com': true,
  'ntnews.com': true,
  'www.telangana.gov.in': true,
  'telangana.gov.in': true,
  'telanganatoday.com': true,
  'www.thehansindia.com': true,
  'thehansindia.com': true,
  'news.google.com': true
};

function isAllowedHost(url, action) {
  var match = String(url || '').match(/^https:\/\/([^\/:?#]+)(?:[\/:?#]|$)/i);
  if (!match) return false;
  var host = match[1].toLowerCase();
  if (/^(localhost|127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.)/.test(host)) return false;
  if (ALLOWED_HOSTS[host]) return true;
  if (action === 'enrich' || action === 'ogimage') {
    for (var base in ALLOWED_HOSTS) {
      if (host.endsWith('.' + base.replace(/^www\./, ''))) return true;
    }
  }
  return false;
}

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || 'rss';
  var targetUrl = (e && e.parameter && e.parameter.url) || '';
  if (!isAllowedHost(targetUrl, action)) {
    return jsonResponse({ error: 'Host not permitted by relay allowlist' });
  }

  try {
    if (action === 'enrich' || action === 'ogimage') {
      var resolved = resolvePublisherHtml(targetUrl);
      var html = resolved.html;
      var paragraphs = extractParagraphs(html);
      var imgUrl = extractMetaImage(html);
      var dataUrl = '';

      if (imgUrl) {
        imgUrl = imgUrl.replace(/&amp;/g, '&');
        try {
          var imgResp = UrlFetchApp.fetch(imgUrl, { followRedirects: true, muteHttpExceptions: true });
          var blob = imgResp.getBlob();
          var contentType = blob.getContentType() || 'image/jpeg';
          if (/^image\//i.test(contentType)) {
            dataUrl = 'data:' + contentType + ';base64,' + Utilities.base64Encode(blob.getBytes());
          }
        } catch (_) {}
      }

      return jsonResponse({
        resolvedUrl: resolved.url,
        imageUrl: imgUrl || '',
        dataUrl: dataUrl,
        paragraphs: paragraphs,
        fullText: paragraphs.join(' ')
      });
    }

    var rssResp = UrlFetchApp.fetch(targetUrl, { followRedirects: true, muteHttpExceptions: true });
    return ContentService
      .createTextOutput(rssResp.getContentText())
      .setMimeType(ContentService.MimeType.XML);
  } catch (err) {
    return jsonResponse({ error: String(err) });
  }
}

function resolvePublisherHtml(url) {
  var currentUrl = url;
  var resp = UrlFetchApp.fetch(currentUrl, { followRedirects: true, muteHttpExceptions: true });
  var html = resp.getContentText() || '';
  if (/news\.google\.com/i.test(currentUrl)) {
    var linkMatch = html.match(/<a[^>]+href=["'](https?:\/\/(?!news\.google\.com|accounts\.google)[^"']+)["']/i)
      || html.match(/data-n-au=["'](https?:\/\/[^"']+)["']/i);
    if (linkMatch && linkMatch[1]) {
      currentUrl = linkMatch[1].replace(/&amp;/g, '&');
      resp = UrlFetchApp.fetch(currentUrl, { followRedirects: true, muteHttpExceptions: true });
      html = resp.getContentText() || '';
    }
  }
  return { url: currentUrl, html: html };
}

function extractMetaImage(html) {
  var m = html.match(/<meta[^>]+property=["'](?:og:image|twitter:image)["'][^>]+content=["']([^"']+)["']/i)
    || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["'](?:og:image|twitter:image)["']/i)
    || html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i);
  return (m && m[1]) ? m[1] : '';
}

function extractParagraphs(html) {
  var cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ');
  var matches = cleaned.match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) || [];
  var out = [];
  for (var i = 0; i < matches.length; i++) {
    var txt = matches[i]
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
    if (txt.length >= 45 && !/cookie|subscribe|copyright|all rights reserved|advertisement/i.test(txt)) {
      out.push(txt);
      if (out.length >= 6) break;
    }
  }
  return out;
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
