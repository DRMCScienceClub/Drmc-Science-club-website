import assert from "node:assert/strict";
import test from "node:test";
import { addressMapLink, defaultContactMapEmbedUrl, googleMapsPlaceIdsMatch, parseGoogleMapsEmbedUrl, parseGoogleMapsLocation } from "../src/lib/content/contact-map";

const clubPlaceUrl = "https://www.google.com/maps/place/DRMC+SCIENCE+CLUB/@23.764378,90.3670071,17z/data=!3m1!4b1!4m6!3m5!1s0x3755c1b71e5e3923:0x129c16a81465aa19!8m2!3d23.764378!4d90.3695874!16s%2Fg%2F11r_cnv_rh";

test("the administrator-supplied embed and saved external link share the club place ID", () => {
  assert.ok(parseGoogleMapsLocation(clubPlaceUrl));
  assert.ok(parseGoogleMapsEmbedUrl(defaultContactMapEmbedUrl));
  assert.equal(googleMapsPlaceIdsMatch(clubPlaceUrl, defaultContactMapEmbedUrl), true);
  assert.equal(googleMapsPlaceIdsMatch(clubPlaceUrl.replace("0x129c16a81465aa19", "0x129c16a81465aa18"), defaultContactMapEmbedUrl), false);
});

test("missing and unsafe URLs cannot produce an iframe", () => {
  for (const value of ["", "javascript:alert(1)", "https://google.com.evil.test/maps?q=club", "https://www.google.com/other?q=club", "http://maps.google.com/?q=club"]) {
    assert.equal(parseGoogleMapsLocation(value), null);
  }
  assert.ok(parseGoogleMapsLocation("https://maps.app.goo.gl/abc"));
  for (const value of ["https://evil.test/maps/embed?pb=!1m18", "https://www.google.com/maps/embed?key=secret", "http://www.google.com/maps/embed?pb=!1m18", "https://www.google.com/maps/embed?pb=!1m18&redirect=https://evil.test"]) {
    assert.equal(parseGoogleMapsEmbedUrl(value), null);
  }
});

test("an address can supply a safe external link when no embeddable map exists", () => {
  const link = new URL(addressMapLink(["Academic Building 3", "Dhaka Residential Model College"]));
  assert.equal(link.hostname, "www.google.com");
  assert.equal(link.searchParams.get("query"), "Academic Building 3, Dhaka Residential Model College");
});
