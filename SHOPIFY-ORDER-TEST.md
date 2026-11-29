# Shopify order flow test

Decision 1 in SHOPIFY-TEST.md (orders): the project owner decided on 2026-11-29 that the label PDF may leave the browser for an order, under GDPR rules. The owner wants each order's PDF in the shop's **Files** library (Content → Files), so the shop can find and delete it.

This test checks, in the development store and before any app code is written:

1. Can the shop page add a PDF to a cart item as a line item property (`/cart/add.js` with a file)?
2. Does the file reach the order, and who can open its URL?
3. Does that upload show up in the Files library by itself, and can it be deleted?
4. Can a **Shopify Flow** workflow copy the PDF into the Files library when an order is created?

If the upload in question 3 can be deleted, or appears in the Files library by itself, the order flow needs no server of our own. If not, the clean way is an app backend that puts the PDF straight into the Files library (SHOPIFY-TEST.md, decision 1).

The test only sends a generated test PDF. It has no user data. AGENTS.md is changed only after this test, once the approach is chosen.

## You need

- The development store `wine-label-wizard-store` with its storefront password.
- A product page in the store (any product).
- Chrome or another desktop browser with developer tools.
- The script `shopify-test/cart-upload-test.js` from this repository.

## Part 1: test payments

Do this once, so test orders cost nothing.

1. In the Shopify admin, open **Settings** → **Payments**.
2. Development stores offer the **(for testing) Bogus Gateway**. If it is not active, click **Activate** (it may be under **Add payment methods** or **Manage**).
3. At checkout, pay with card number **1** (success), any name, any future expiry date and any 3-digit security code.

## Part 2: add a test PDF to the cart

1. Open the store and enter the storefront password.
2. Open any **product page** (the address contains `/products/`).
3. Open the developer tools: **View** → **Developer** → **JavaScript Console** (Mac: `⌥ ⌘ J`).
4. If Chrome asks you to type `allow pasting` before pasting, type it and press Enter.
5. Copy the whole file `shopify-test/cart-upload-test.js`, paste it into the console and press Enter.
6. The console shows either:
   - **"File URL (write it down …)"** and a `https://cdn.shopify.com/…` address. Copy it into the results table.
   - Or an error with an HTTP status. Copy the message into the table. That is also a result.
7. Open the cart. Write down whether the cart shows the property **Label PDF** and the file.
8. Go to checkout and place the order with the test card from Part 1. Use a test email address.

## Part 3: check the order and the file

1. Admin → **Orders** → open the new order. Is **Label PDF** shown at the line item, with a link?
2. Open the file URL in a **private browser window** (not signed in to anything). Does the PDF open? It should show the line "Wine Label Wizard upload test …".
3. Admin → **Content** → **Files**. Is the test PDF listed there? Search for `label-test`.
4. If it is listed: delete it there. Wait a few minutes, then open the URL again in a new private window (the CDN may cache it for a while). Does it still open?
5. If it is not listed: look for any way in the admin to delete the file (at the order, or elsewhere). Write down what you find, or "none".

## Part 4: Shopify Flow copies the PDF into Files

Shopify Flow is Shopify's free automation app. Its action **Send Admin API request** can call the Admin API's `fileCreate`, which downloads a file from a URL into the Files library.

### Install Flow

1. Admin → **Apps** → search for **Shopify Flow** (by Shopify) → **Install**.

### Create the workflow

1. Open **Flow** → **Create workflow** → **Create custom workflow** (or "Start from scratch").
2. Click **Select a trigger** → choose **Order created**.
3. Click **+** below the trigger → **Condition**. Set it to: _Order → Line items → Custom attributes → Key_ **is equal to** `Label PDF`, with **at least one of** the line items. (The labels may differ slightly. The aim is: only orders with a label run the action.)
4. On the **Then** path, click **+** → **Action** → **Send Admin API request**.
5. In **Mutation**, choose **fileCreate**. If `fileCreate` is not in the list, write that in the results. It is an important result.
6. In **Mutation inputs**, select everything (**⌘ A**) and delete it. Flow fills the field with an example `{ "files": [ … ] }` block with empty values, and it is longer than the visible part of the field. Then paste the text below, from `{%- assign` to the last `}`, without the lines with three backticks. The field must end with that `}`. Scroll to the end of the field and check: if the example block is still below it (in the 2026-11-29 test it was, as lines 21–31), delete it, otherwise Flow reports "Mutation input evaluated to invalid JSON".

   ```liquid
   {%- assign pdf_url = "" -%}
   {%- for lineItems_item in order.lineItems -%}
     {%- for customAttributes_item in lineItems_item.customAttributes -%}
       {%- if customAttributes_item.key == "Label PDF" -%}
         {%- assign pdf_url = customAttributes_item.value -%}
       {%- endif -%}
     {%- endfor -%}
   {%- endfor -%}
   {%- assign url_start = pdf_url | slice: 0, 2 -%}
   {%- if url_start == "//" -%}{%- assign pdf_url = pdf_url | prepend: "https:" -%}{%- endif -%}
   {
     "files": [
       {
         "originalSource": "{{ pdf_url }}",
         "contentType": "FILE",
         "filename": "order-{{ order.name | remove: '#' }}-label.pdf",
         "alt": "Label for order {{ order.name }}"
       }
     ]
   }
   ```

   For this test it copies one PDF per order (the last one found). Several labels per order come later.

7. Click **Turn on workflow** (top right). Flow may ask to approve permissions: approve them and write down which ones it asked for.

### Run it

1. Repeat **Part 2** (a new test PDF and a new test order).
2. Flow → open the workflow → **Recent runs**. Open the newest run. Write down whether it succeeded. Copy any error, including `userErrors` from `fileCreate`.
3. Admin → **Content** → **Files**: is there a file `order-<number>-label.pdf`? Does it open, and does it show the test line?
4. Delete that file in Files. After a few minutes, does its URL still open in a private window?
5. Does the **original** URL (the one at the order) still open? If yes, deleting in Files removes only the copy.

## Part 5: does Shopify delete the original upload? (erasure test)

Parts 3 and 4 showed that the shop cannot delete the original cart upload (`…/uploads/<hash>.pdf`). This part checks whether Shopify deletes it when the shop asks Shopify to erase a customer's personal data (GDPR Art. 17). If it does, the cart upload plus Flow (option 1) can meet deletion requests without a server of our own.

Shopify may carry out the erasure only after a waiting time (for example when the customer ordered recently). Write down what the admin says. The test may take days or months to finish.

Do not delete or archive the test orders before this part is finished: the order holds the link to the original upload.

### Prepare

1. Admin → **Customers**. Open the customer of the test orders (the test email address used at checkout).
2. Write down the customer's orders (for example #1001 to #1006) and, for each order that still has it, the **Label PDF** link at the line item. Also note the original upload of order #1006 (the order whose Files copy was deleted in Part 4) and the first test PDF:
   `https://cdn.shopify.com/s/files/1/1011/5226/0416/uploads/223b55904332ac856c3fe64440fffd77.pdf`
3. Open each link in a private window and check that it still opens.

### Ask for the erasure

1. On the customer's page, click **More actions** (or **⋯**) → **Erase personal data**.
2. Read the dialog and write down what it says about **when** the data is erased, and what is erased.
3. Confirm. Write down the date and time.

### Check

1. Right after confirming: does the customer page show a pending erasure request? Write down the text.
2. **Once Shopify reports the erasure as done** (the customer page or an email may say so; if not, check again after 10 days, then monthly):
   - Do the orders still exist, and is the customer's name and email removed from them?
   - Is the **Label PDF** property still at the line items?
   - Do the original upload URLs from "Prepare" still open in a new private window?
3. Optional, in parallel: ask **Shopify Support** (Admin → **?** → **Help** → chat) whether files uploaded through a cart line item property (`/s/files/…/uploads/…`) can be deleted, and how. Write down the answer and the date.

## Optional: size limit

The designer's real PDFs (with fonts and a photo) can be several MB. In the script, set `PAD_MB` to `5`, then `10`, then `20`, and run Part 2 each time (an order is not needed). Write down the largest size that works and the error for the first size that fails. Afterwards remove those cart items.

## Results

Fill in during the test.

| #   | Question                                                     | Result                                                                                                                                      |
| --- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `/cart/add.js` with the PDF works (file URL or error)        | Yes (2026-11-29): `https://cdn.shopify.com/s/files/1/1011/5226/0416/uploads/<hash>.pdf`                                                     |
| 2   | Cart shows the property and the file                         | Yes: link named `<hash>.pdf`; the original file name is not kept                                                                            |
| 3   | Order shows **Label PDF** with a link                        | Yes: test order placed with the Bogus Gateway, link at the line item                                                                        |
| 4   | File URL opens in a private window                           | Yes: anyone with the link can open it, without signing in                                                                                   |
| 5   | Upload is listed in Content → Files by itself                | No: searched for the hash and `label-test`                                                                                                  |
| 6   | Upload can be deleted (where, and does the URL stop?)        | No: only the property can be removed in the order. The file URL still opens after more than 30 minutes, so the original upload stays online |
| 7   | Flow offers `fileCreate` in Send Admin API request           | Yes                                                                                                                                         |
| 8   | Permissions Flow asked for                                   | Not written down                                                                                                                            |
| 9   | Flow run succeeded, `order-<number>-label.pdf` is in Files   | Yes, after deleting Flow's example block from the field: `order-1006-label.pdf` is in Files and opens                                       |
| 10  | Deleting the Files copy stops its URL                        | Yes: its URL stops working                                                                                                                  |
| 11  | Original order URL still opens after deleting the copy       | Yes: deleting the Files copy does not delete the original upload                                                                            |
| 12  | Largest PDF size that uploads (optional)                     | Not tested                                                                                                                                  |
| 13  | What the erasure dialog says (when, what), date requested    |                                                                                                                                             |
| 14  | Erasure done (date); customer data removed from the orders   |                                                                                                                                             |
| 15  | **Label PDF** property still at the line items after erasure |                                                                                                                                             |
| 16  | Original upload URLs still open after erasure                |                                                                                                                                             |
| 17  | Shopify Support's answer on deleting cart uploads (optional) |                                                                                                                                             |

## After the test

- Delete the test orders (or archive them) and the test files, but only after Part 5 is finished.
- The results go into SHOPIFY-TEST.md, decision 1. That also corrects its claim that the storefront has no file upload.
- Then the owner chooses between Flow (no server of our own) and an app backend, and AGENTS.md gets the new privacy rule.
