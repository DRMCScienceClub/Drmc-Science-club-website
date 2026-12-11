import assert from "node:assert/strict";
import test from "node:test";
import { addressMapLink, parseGoogleMapsLocation } from "../src/lib/content/contact-map";

test("a configured Google Maps search link yields the same location for the embed", () => {
  const map = parseGoogleMapsLocation("https://maps.google.com/?q=Dhaka+Residential+Model+College");
  assert.ok(map?.embed);
  assert.equal(new URL(map.embed).searchParams.get("q"), new URL(map.link).searchParams.get("q"));
});

test("a Google Maps place link embeds its place coordinates instead of its viewport", () => {
  const map = parseGoogleMapsLocation("https://www.google.com/maps/place/DRMC+SCIENCE+CLUB/@23.7645636,90.3690334,19.72z/data=!4m14!8m2!3d23.7654606!4d90.3688302!3m5!8m2!3d23.764378!4d90.3695874?entry=ttu");
  assert.ok(map?.embed);
  assert.equal(new URL(map.embed).searchParams.get("q"), "23.764378,90.3695874");
});

test("missing and unsafe URLs cannot produce an iframe", () => {
  for (const value of ["", "javascript:alert(1)", "https://google.com.evil.test/maps?q=club", "https://www.google.com/other?q=club", "http://maps.google.com/?q=club"]) {
    assert.equal(parseGoogleMapsLocation(value), null);
  }
  assert.equal(parseGoogleMapsLocation("https://maps.app.goo.gl/abc")?.embed, null);
});

test("an address can supply a safe external link when no embeddable map exists", () => {
  const link = new URL(addressMapLink(["Academic Building 3", "Dhaka Residential Model College"]));
  assert.equal(link.hostname, "www.google.com");
  assert.equal(link.searchParams.get("query"), "Academic Building 3, Dhaka Residential Model College");
});
