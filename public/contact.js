'use strict';
// Public client identifier; no database management key is exposed.
const publicKey = "sb_publishable_8i8D_yzFA8N2Rnu8dwl3wQ_o5bjAmmb";
const form = document.querySelector('#support-form');
const status = document.querySelector('#form-status');
const fieldset = form.querySelector('fieldset');
const submit = form.querySelector('button[type="submit"]');
let requestId = crypto.randomUUID();
form.addEventListener('input',()=>{ requestId = crypto.randomUUID(); });
form.addEventListener('submit',async(event)=>{
  event.preventDefault();
  if (!form.reportValidity() || fieldset.disabled) return;
  const body = {
    id:requestId,category:form.elements.category.value,message:form.elements.message.value.trim(),
    email:form.elements.email.value.trim(),version:form.elements.version.value.trim(),
    website:form.elements.website.value,consent:document.querySelector('#consent').checked
  };
  if (body.message.length < 10) {status.textContent='内容を10文字以上でご記入ください。';form.elements.message.focus();return;}
  fieldset.disabled=true;
  submit.textContent='送信中…';
  status.textContent='';
  try {
    const response = await fetch('https://rkqylpefkzdzrvhkutny.supabase.co/functions/v1/support-submit',{
      method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${publicKey}`,apikey:publicKey},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)
    });
    const result = await response.json();
    if (!response.ok) {
      if (response.status===429) throw new Error('送信回数の上限に達しました。時間をおいて、改めてお試しください。');
      if (response.status===400) throw new Error('入力内容を確認してください。内容は10〜4,000文字でご記入ください。');
      throw new Error('現在受け付けできません。入力内容は残っていますので、時間をおいて再送信してください。');
    }
    if (typeof result.id !== 'string' || result.id !== requestId) throw new Error('受付を確認できませんでした。入力内容を残したまま、もう一度お試しください。');
    document.querySelector('#receipt').value=result.id;
    form.hidden=true;
    const success=document.querySelector('#form-success');
    success.hidden=false;
    success.focus();
  } catch (error) {
    status.textContent = error.name === 'TimeoutError' || error.name === 'TypeError' ? '通信を確認できませんでした。入力内容は残っています。同じ内容で再送信しても重複登録されません。' : error.message;
  } finally {
    fieldset.disabled=false;
    submit.textContent='お問い合わせを送信 ↗';
  }
});
