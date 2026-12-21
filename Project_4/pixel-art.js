const PixelArt = (() => {
   function pixelSize(availWidth, artWidth) {
      const dpr = window.devicePixelRatio || 1;
      const scale = Math.floor((availWidth * dpr) / artWidth);
      if (scale < 1) return Math.max(availWidth, 1) / artWidth;
      return scale / dpr;
   }

   function fit(img) {
      const box = img.parentElement;
      if (img.naturalWidth === 0) return;

      const style = getComputedStyle(box);
      const availWidth =
         box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const availHeight = parseFloat(style.maxHeight) || Infinity;
      const px = Math.min(
         pixelSize(availWidth, img.naturalWidth),
         pixelSize(availHeight, img.naturalHeight),
      );

      img.style.width = img.naturalWidth * px + "px";
      img.style.height = img.naturalHeight * px + "px";
   }

   document.querySelectorAll("img.pixel-art").forEach((img) => {
      fit(img);
      img.addEventListener("load", () => fit(img));
      new ResizeObserver(() => fit(img)).observe(img.parentElement);
      window.addEventListener("resize", () => fit(img));
   });

   return { pixelSize };
})();
