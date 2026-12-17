# Licence Manager (Firebase + GitHub Pages)

This folder is the admin website. It lets you create a licence for a company,
set how many days it is valid, extend it, revoke it or delete it.
The desktop software (`MaanPalaceStore.exe`) checks its licence here.

## 1. Create the Firebase project

1. Go to https://console.firebase.google.com and create a project (free Spark plan is enough).
2. In the project, open **Build > Firestore Database > Create database**.
   Choose a location and start in **Production mode**.
3. Open the **Rules** tab and replace the rules with the contents of `firestore.rules` in this folder. Publish.
4. Open **Build > Authentication > Get started > Email/Password** and enable it.
5. Open **Authentication > Users > Add user** and create your admin login (email + password).
6. Open **Project settings** (gear icon) > **Your apps** > **Web** (`</>`).
   Register an app (any nickname). Copy the config values.

## 2. Fill the settings

The company code is the primary key of each licence in Firestore. Each code is one
document in the `licenses` collection.


1. Open `docs/firebase-config.js` and paste the config values from step 1.6.
2. Open `src/License.cs` and set the same two values:
   ```csharp
   public const string ProjectId = "your-project-id";
   public const string ApiKey = "your-api-key";
   ```
3. Run `build.bat` to rebuild `bin\MaanPalaceStore.exe`.
   Copy the new exe to the company PCs.

The web API key is not a secret. It only identifies the Firebase project.
The Firestore rules protect the data.

## 3. Publish the website on GitHub Pages

1. Push the website files (`docs` folder) to the `main` branch of this repository.
2. In the repository open **Settings > Pages**.
3. Source: **Deploy from a branch**. Branch: `main`. Folder: `/ (root)`. Save.
4. Open **Firebase Console > Authentication > Settings > Authorized domains** and add
   `your-github-name.github.io`.
5. Wait one or two minutes. The site is at `https://your-github-name.github.io/your-repo/`.

## 4. Use it

1. Open the website and sign in with your admin email and password.
2. Enter the company name, a company code and the date until which the licence is valid.
   The company code is the primary key. It can be 3 to 32 letters, numbers or hyphens
   (for example `MAAN01`). Click **Generate code** to get a random code like `MP-7KQ2-...`.
   Click **Create licence**. The site shows the code and copies it.
3. Give that company code to the company. On first start the software asks for the company code.
4. On every start, when internet is available, the software reads the licence from
   Firestore and saves the expiry date in `%LOCALAPPDATA%\StoreManager\licence.ini`.
5. Without internet the software uses the saved expiry date.
6. When the date has passed, the software shows:
   **Licence expired. Please connect to internet and contact 6378584041.**
7. To extend a licence, use **+30 days** or **Edit** on the website.
   To stop it early, use **Revoke** or **Delete**.

## Notes

- The company PC needs internet at least once, to activate the key and to receive
  a longer expiry date after you extend it.
- One key works on the company's PCs unless you delete it or revoke it.
- Do not put the admin email or password in the desktop code. Only the web API key goes there.
