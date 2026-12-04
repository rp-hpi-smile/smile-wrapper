$R = 'C:\Users\james_ng2\Repositories\smile-wrapper'
$T = $env:TEMP
$out = "$T\check-summary.txt"
"start $(Get-Date)" | Out-File $out
Set-Location $R
$files = 'src/modules/summary/app/main.js', 'src/views/SummaryView.vue', 'src/stores/session.js', 'src/views/__tests__/SummaryView.test.js', 'src/modules/summary/__tests__/errorPaths.test.js'
& node "$R\node_modules\prettier\bin\prettier.cjs" --write @files *> "$T\pr.log"
"prettier exit $LASTEXITCODE" | Add-Content $out
& node "$R\node_modules\vitest\vitest.mjs" --run *> "$T\vt.log"
"vitest exit $LASTEXITCODE" | Add-Content $out
& node "$R\node_modules\oxlint\bin\oxlint" @files *> "$T\ox.log"
"oxlint exit $LASTEXITCODE" | Add-Content $out
& node "$R\node_modules\eslint\bin\eslint.js" @files *> "$T\es.log"
"eslint exit $LASTEXITCODE" | Add-Content $out
& node "$R\node_modules\vite\bin\vite.js" build *> "$T\build.log"
"app build exit $LASTEXITCODE" | Add-Content $out
& node "$R\node_modules\vite\bin\vite.js" build --config "$R\shot-tmp\vite.shot.config.js" *> "$T\sb.log"
"shot build exit $LASTEXITCODE" | Add-Content $out
"done $(Get-Date)" | Add-Content $out
