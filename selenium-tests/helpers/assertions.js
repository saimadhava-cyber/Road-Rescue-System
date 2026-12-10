const assert = require('assert');
const { By, Key, waitForVisible, waitForPageShown, resetAppState } = require('./driver');

async function getEl(driver, cssSelector) {
  return driver.findElement(By.css(cssSelector));
}

async function setInputValue(driver, cssSelector, value) {
  const el = await getEl(driver, cssSelector);
  await driver.executeScript((elem, val) => {
    elem.value = val;
    elem.dispatchEvent(new Event('input', { bubbles: true }));
  }, el, value);
  return el;
}

async function triggerBlur(driver, cssSelector) {
  const el = await getEl(driver, cssSelector);
  await driver.executeScript((elem) => {
    elem.dispatchEvent(new Event('blur', { bubbles: true }));
  }, el);
}

async function clickEl(driver, cssSelector) {
  const el = await getEl(driver, cssSelector);
  await driver.executeScript((elem) => {
    elem.scrollIntoView({ block: 'center', behavior: 'instant' });
    elem.click();
  }, el);
  return el;
}

async function submitForm(driver, formSelector) {
  const el = await getEl(driver, formSelector);
  await driver.executeScript((form) => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }, el);
}

async function hasClass(driver, cssSelector, className) {
  const el = await getEl(driver, cssSelector);
  const cls = (await el.getAttribute('class')) || '';
  return cls.split(/\s+/).includes(className);
}

async function isHidden(driver, cssSelector) {
  return await hasClass(driver, cssSelector, 'hidden');
}

async function getText(driver, cssSelector) {
  const el = await getEl(driver, cssSelector);
  return (await el.getText()) || (await el.getAttribute('textContent')) || '';
}

module.exports = {
  assert,
  By,
  Key,
  waitForVisible,
  waitForPageShown,
  resetAppState,
  getEl,
  setInputValue,
  triggerBlur,
  clickEl,
  submitForm,
  hasClass,
  isHidden,
  getText
};
